/** A phone without a screen: the app's own store, sign-in, client and sender, on real files. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createClient, type Client } from '@/network/client';
import { createAuth, type Auth, type ThisDevice } from '@/services/auth/auth';
import { INSTALL_ID, openEntries } from '@/services/auth/entries';
import { openRecordStore, type RecordStore } from '@/services/record-store/store';
import { rowsOf } from '@/services/record-store/testing';
import type { FinalAnswers, Receipt, YesOrNo } from '@/services/record-store/types';
import { trustedKeys } from '@/services/sync/keys';
import { createSender, type Run, type Sender } from '@/services/sync/sender';
import { createTransport, type SentRecord, type Transport } from '@/services/sync/transport';
import type { OpenMember } from '@/storage/member-files';
import { memoryKeys, nodeRandom, nodeSha256 } from '@/storage/node';
import { mustBeOpen, PhoneFolder } from '@/storage/node/phone';

import { throughNetwork, type Exchange, type NetworkFault } from '../transport-faults';

import type { Household } from './households';
import { register, type OnPhone } from './register';
import { failWith, STACK, type ReceiptKey, type Switch } from './stack';

const PACKAGE = join(import.meta.dirname, '../../../apps/mobile/package.json');
const { version } = JSON.parse(readFileSync(PACKAGE, 'utf8')) as { version: string };
const APP = { build: 1, version };
const SYSTEM = { platform: 'android', osVersion: '14' } as const;

/**
 * What the form knows at Save of where a family was met. At home it is in turn that nobody looked,
 * that nothing was found under Required, and a reading. Somewhere else nobody ever looks.
 */
function located(
  atHome: YesOrNo,
  turn: number,
  at: string,
): Pick<FinalAnswers, 'location' | 'flags'> {
  if (atHome === 'no') return { location: { reason: 'met_elsewhere' }, flags: [] };
  const found = { lat_ud: 12_971_601 + turn, lon_ud: 77_594_603 - turn, accuracy_m: turn, at };
  switch (turn % 3) {
    case 0:
      return { location: { reason: 'rule_off' }, flags: [] };
    case 1:
      return { location: { reason: 'no_signal_indoors' }, flags: ['location_missing'] };
    default:
      return { location: found, flags: [] };
  }
}

/** What the app has while it runs. */
interface Running {
  readonly memberId: string;
  readonly device: ThisDevice;
  readonly auth: Auth;
  readonly client: Client;
  readonly member: OpenMember;
  readonly store: RecordStore;
  readonly transport: Transport;
  readonly sender: Sender;
}

/** One answer of the server for one household. */
export interface Answered {
  readonly record_id: string;
  readonly answer: string;
  readonly reason?: string;
  readonly receipt?: Receipt;
}
export type Counts = Readonly<Record<string, number>>;

/** In the replies to batches. A new session has none. */
export const answersIn = (exchanges: readonly Exchange[]): readonly Answered[] =>
  exchanges.flatMap(({ status, reply }) =>
    status === 200 ? ((JSON.parse(reply) as { items?: Answered[] }).items ?? []) : [],
  );

/** How often the server gave each answer. */
export function counted(answers: readonly Answered[]): Counts {
  const counts: Record<string, number> = {};
  for (const { answer } of answers) counts[answer] = (counts[answer] ?? 0) + 1;
  return counts;
}

/** The last entry that each restore of the server left, by the epoch that it began. */
export type Floors = Readonly<Record<string, number>>;
/** Those that a phone has heard of, as its file has them. */
export const floorsIn = (written: unknown): Floors =>
  JSON.parse((written as string | null | undefined) ?? '{}') as Floors;

/** How many households stand where. What is not named is 0. */
export interface Holding {
  readonly saved?: number;
  readonly received?: number;
  readonly held?: number;
  readonly onServer: number;
}

export class TestPhone {
  readonly folder: PhoneFolder;
  /** Whose receipts the app believes: the key that signs now, and the spare. */
  trusts: readonly ReceiptKey[] = [STACK.receiptKey];
  /** What happens to the next requests, in this order. Null: nothing. */
  readonly faults: (NetworkFault | null)[] = [];
  /** Every request that left this phone. */
  readonly exchanges: Exchange[] = [];
  onTheWay: (body: string) => string = (body) => body;
  passed: (what: 'asked' | 'answered') => void = () => undefined;
  /** What Save said was kept. All of it has to be there for ever. */
  readonly #promised = new Set<string>();
  #running: Running | null = null;

  constructor(folder: PhoneFolder) {
    this.folder = folder;
  }

  /** The phone of a new member who has signed in and saved these households. */
  static async with(households: readonly Household[]): Promise<TestPhone> {
    const given = await register.newPhone();
    const phone = new TestPhone(new PhoneFolder());
    const keys = memoryKeys(phone.folder.keys);
    await keys.set(INSTALL_ID, given.install_id);
    // What a sign-in leaves on a phone (services/auth/auth.ts).
    const entries = openEntries(keys, given.install_id);
    const memberId = given.member_id;
    await entries.write('members.here', { memberIds: [memberId] });
    await entries.writeOf('device', memberId, {
      deviceId: given.device_id,
      deviceCode: given.device_code,
      mobile: given.mobile,
    });
    await entries.writeOf('upload', memberId, { credential: given.upload_credential });
    await entries.writeOf('session', memberId, {
      accessToken: given.access_token,
      refreshToken: given.refresh_token,
    });
    await entries.write('member.current', { memberId });
    await phone.start();
    await phone.save(households);
    return phone;
  }

  /** Another phone in the same state, to be looked at later. */
  twin(): TestPhone {
    const twin = new TestPhone(this.folder.twin());
    this.#promised.forEach((id) => twin.#promised.add(id));
    return twin;
  }

  /** The app's sign-in service and its client, on this phone's key store and network. */
  #services() {
    // The two need each other: a refused token is renewed through the same client.
    const server = { send: (...asked: Parameters<Client['send']>) => client.send(...asked) };
    const auth = createAuth({
      server: server as Client,
      keys: memoryKeys(this.folder.keys),
      firstRun: { isMarked: () => true, mark: () => undefined },
      newId: randomUUID,
      now: Date.now,
      language: () => 'kn',
      phone: { ...SYSTEM, model: 'Synthetic One' },
    });
    const client = createClient({
      ...SYSTEM,
      baseUrl: STACK.url,
      appVersion: APP.version,
      appBuild: String(APP.build),
      credentials: auth,
      newKey: randomUUID,
      fetch: throughNetwork(STACK.at, {
        nextFault: () => this.faults.shift() ?? null,
        onTheWay: (body) => this.onTheWay(body),
        leaving: (exchange) => this.exchanges.push(exchange),
        passed: (what) => this.passed(what),
      }),
    });
    return { auth, client };
  }

  /** As a member does it, with the code that the server sent. */
  async signIn(mobile: string, readCode: () => string): Promise<void> {
    const { auth } = this.#services();
    await auth.open();
    await auth.requestCode(mobile);
    await auth.verifyCode(readCode());
  }

  /** Opens the app on what is in the phone's folder and in its key store. */
  async start(): Promise<void> {
    const { auth, client } = this.#services();
    await auth.open();
    const { memberId, device } = auth.state();
    if (memberId === null || device === null) throw new Error('Nobody is signed in here.');

    const { members } = await this.folder.start();
    const member = mustBeOpen(await members.open(memberId));
    const store = await openRecordStore({
      member,
      memberId,
      device,
      app: APP,
      clock: { now: () => new Date() },
      random: nodeRandom,
      sha256: nodeSha256,
    });
    const transport = createTransport({ server: client, credentialOf: auth.uploadCredential });
    const sender = createSender({
      recordsOf: (asked) => (asked === memberId ? store : null),
      transport,
      keys: trustedKeys(this.trusts),
    });
    this.#running = { memberId, device, auth, client, member, store, transport, sender };
  }

  /** The member closes the app. */
  async close(): Promise<void> {
    await this.app.member.database.close();
    this.#running = null;
  }

  get app(): Running {
    if (this.#running === null) throw new Error('The app does not run.');
    return this.#running;
  }

  /** Every answer through the draft and then Save, as the form does it. */
  async save(households: readonly Household[], formVersion = 1): Promise<void> {
    const { store } = this.app;
    for (const { at_home: atHome, place, answers } of households) {
      const { recordId, createdAt: at } = await store.createDraft(formVersion, 'meeting');
      await store.putProgress(recordId, { atHome, consentAt: at });
      for (const [code, answer] of Object.entries(answers)) {
        await store.putAnswer(recordId, null, code, answer);
      }
      await store.putPlace(recordId, place);
      const consent = { at, notice_version: 1 };
      const { location, flags } = located(atHome, this.#promised.size, at);
      await store.save(recordId, { answers, persons: {}, consent, location, flags, atHome });
      this.#promised.add(recordId);
    }
  }

  /** The server fails in these ways for this phone, and for no other. */
  serverFails(...switches: readonly Omit<Switch, 'device_code'>[]): Promise<void> {
    const { code } = this.app.device;
    return failWith(switches.map((one) => ({ ...one, device_code: code })));
  }

  /** One run of the sender, and what the server said in it. */
  async sync(): Promise<Run & { readonly answers: Counts }> {
    const before = this.exchanges.length;
    const run = await this.app.sender.runOnce(this.app.memberId);
    if (run === null) throw new Error('Another run is under way.');
    return { ...run, answers: counted(answersIn(this.exchanges.slice(before))) };
  }

  /** The very households of one request once more, past the sender. */
  async sendAgain({ body }: Exchange): Promise<readonly Answered[]> {
    const { items } = JSON.parse(body) as { items: SentRecord[] };
    const said = await this.app.transport.send(this.app.memberId, 'session', items);
    return (said as { items: Answered[] }).items;
  }

  /** The next run, with nothing in its way: every household gets through, with these answers. */
  async sendsTheRest(expected: Counts): Promise<void> {
    const { ending, answers } = await this.sync();
    assert.deepEqual({ ending, answers }, { ending: 'all_sent', answers: expected });
    await this.mustHold({ received: this.#promised.size, onServer: this.#promised.size });
  }

  /** The households as they stand in the phone's file. */
  async records(): Promise<readonly OnPhone[]> {
    const { records, revisions, receipts, status } = await rowsOf(this.app.member);
    const floors = Object.entries(floorsIn(status['epoch_floors']));
    // The receipt of what a restore has lost stays in the file, and says nothing any more.
    const isLost = ({ ledger_epoch: of, ledger_no: number }: Readonly<Record<string, unknown>>) =>
      floors.some(([epoch, floor]) => (of as number) < Number(epoch) && (number as number) > floor);
    return records.map((record) => {
      const id = record['id'] as string;
      const row = receipts.findLast((one) => one['record_id'] === id && !isLost(one));
      const { answer: _answer, stored_at: _storedAt, ...receipt } = row ?? {};
      return {
        id,
        state: record['state'] as string,
        hold_reason: record['hold_reason'] as string | null,
        revisions: Object.fromEntries(
          revisions
            .filter((one) => one['record_id'] === id)
            .map(({ rev, hash }) => [String(rev), hash as string]),
        ),
        receipt: row === undefined ? null : (receipt as unknown as Receipt),
      };
    });
  }

  /** So many households in each state on the phone, so many on the server, and nothing amiss. */
  async mustHold({ saved = 0, received = 0, held = 0, onServer }: Holding): Promise<void> {
    const { stored, states } = await this.mustBeWhole();
    assert.deepEqual({ ...states, onServer: stored }, { saved, received, held, onServer });
  }

  /**
   * The check after every step, whatever happened: all that was ever saved is on the phone with
   * its right hash, counts as sent only with the server's own receipt, and stands on the server
   * once or, where it still waits, once or not at all.
   */
  async mustBeWhole() {
    const records = await this.records();
    assert.deepEqual(new Set(records.map(({ id }) => id)), this.#promised);
    const { looked, wrong } = await this.app.store.verifyAllHashes();
    assert.deepEqual({ looked, wrong }, { looked: records.length, wrong: [] });
    for (const { id, state, receipt } of records) {
      assert.equal(receipt === null, state === 'saved', `${id} is ${state}`);
    }
    const { stored, problems } = await register.compare(this.app.device.id, records);
    assert.deepEqual(problems, []);
    const inState = (state: string) => records.filter((one) => one.state === state).length;
    const states = {
      saved: inState('saved'),
      received: inState('received'),
      held: inState('held'),
    };
    return { stored, states };
  }
}
