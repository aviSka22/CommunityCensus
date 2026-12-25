/** A phone without a screen: the app's own sign-in, store and engine, on real files. */
import assert from 'node:assert/strict';

import type { components } from '@/network/generated/api-types';
import type { Auth } from '@/services/auth/auth';
import { finalLocation } from '@/services/location/service';
import type {
  Answers,
  Draft,
  FinalAnswers,
  Receipt,
  RecordContent,
  Saved,
  YesOrNo,
} from '@/services/record-store/types';
import type { AfterBatches } from '@/services/sync/engine';
import type { Run } from '@/services/sync/sender';
import { TestClock } from '@/services/sync/testing';
import type { SentRecord } from '@/services/sync/transport';
import { currentName } from '@/storage/member-files';
import { Killed, PhoneFolder } from '@/storage/node/phone';

import { throughNetwork, type Exchange, type NetworkFault, type Passed } from '../transport-faults';

import { APP, openApp, type App } from './app';
import { enrolIn } from './enrol';
import { filesOf, formsIn, givenIn, householdsIn, mustAgree, type Given, type Rows } from './files';
import type { Household } from './households';
import { register, type OnPhone } from './register';
import { failWith, STACK, type ReceiptKey, type Switch } from './stack';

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

/** What a request for households carried, and on what it went. Two at once would be a fault. */
export interface Batch {
  readonly on: 'session' | 'credential' | 'both' | 'nothing';
  readonly items: readonly SentRecord[];
  readonly ids: readonly string[];
  readonly status: number | null;
}

export const batchesIn = (exchanges: readonly Exchange[]): readonly Batch[] =>
  exchanges
    .filter(({ path }) => path === '/v1/sync/batch')
    .map(({ headers, body, status }) => {
      const isInName = 'Authorization' in headers;
      const isOnCredential = 'X-Upload-Credential' in headers;
      const { items } = JSON.parse(body) as { items: SentRecord[] };
      const on =
        isInName && isOnCredential
          ? 'both'
          : isInName
            ? 'session'
            : isOnCredential
              ? 'credential'
              : 'nothing';
      return { on, items, ids: items.map(({ record_id }) => record_id), status };
    });

type Report = components['schemas']['CheckinReport'];
/** What a phone has said of itself, whatever became of the answers. */
export const reportsIn = (exchanges: readonly Exchange[]): readonly Report[] =>
  exchanges
    .filter(({ path }) => path === '/v1/sync/checkin')
    .map(({ body }) => JSON.parse(body) as Report);
/** How many receipts have failed since the time before, in each check-in that tells of any. */
export const failedReceiptsIn = (exchanges: readonly Exchange[]): readonly number[] =>
  reportsIn(exchanges)
    .flatMap(({ events }) => events)
    .flatMap(({ detail }) => ('count' in detail ? [detail.count] : []));

/** How often the server gave each answer. */
export function counted(answers: readonly Answered[]): Counts {
  const counts: Record<string, number> = {};
  for (const { answer } of answers) counts[answer] = (counts[answer] ?? 0) + 1;
  return counts;
}

/**
 * How many households stand where. `received` and `held` is what the server has said of them, also
 * where a copy has secured them since and where their details are gone. What is not named is 0.
 */
export interface Holding {
  readonly saved?: number;
  readonly received?: number;
  readonly held?: number;
  readonly onServer: number;
}

/** Whose households are on this phone. */
interface Here {
  readonly mobile: string;
  readonly deviceId: string;
  readonly deviceCode: string;
  /** What Save said was kept: the hash of each revision, by household. All of it stays for ever. */
  readonly promised: Map<string, Map<number, string>>;
  /**
   * The forms as they stood at a Save that did not come to its end: the app was ended in it, or
   * could not write. Nobody knows what became of them until somebody looks.
   */
  readonly unsure: Map<string, Given>;
}

/** What the app is built with, where it is not as in every other test. */
type OfItsOwn = Partial<Pick<TestPhone, 'build' | 'trusts' | 'checkIn'>>;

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

const turn = () => new Promise((resolve) => setImmediate(resolve));

export class TestPhone {
  readonly folder: PhoneFolder;
  /** Time goes by for the app only when a test says so. */
  readonly clock = new TestClock();
  build = APP;
  /** Whose receipts the app believes: the key that signs now, and the spare. */
  trusts: readonly ReceiptKey[] = [STACK.receiptKey];
  /** What stands in the place of the app's own check-in, if anything does. */
  checkIn: AfterBatches | undefined;
  /** From 0 to 1, for the random part of each wait. */
  chance: () => number = Math.random;
  /** What happens to the next requests, in this order. Null: nothing. */
  readonly faults: (NetworkFault | null)[] = [];
  /** And to every other one. */
  network: (exchange: Exchange) => NetworkFault | null = () => null;
  /** Every request that left this phone. */
  readonly exchanges: Exchange[] = [];
  onTheWay: (body: string) => string = (body) => body;
  onTheWayBack: (reply: string) => string = (reply) => reply;
  passed: (what: Passed) => void = () => undefined;
  readonly #here = new Map<string, Here>();
  #app: App | null = null;
  #isSeen = false;
  /** Ends what starts runs by themselves. Null until somebody has the app before them. */
  #stop: (() => void) | null = null;

  constructor(folder: PhoneFolder) {
    this.folder = folder;
    // The app writes down whole seconds.
    this.clock.set(Math.floor(Date.now() / 1000) * 1000);
  }

  /** The phone of a new member who has signed in and saved these households. */
  static async with(households: readonly Household[], own: OfItsOwn = {}): Promise<TestPhone> {
    const phone = Object.assign(new TestPhone(new PhoneFolder()), own);
    await phone.start();
    await phone.signInAs();
    await phone.save(households);
    return phone;
  }

  /** Another phone in the same state, to be looked at later. */
  twin(): TestPhone {
    const twin = new TestPhone(this.folder.twin());
    for (const [memberId, { promised, unsure, ...here }] of this.#here) {
      const copy = new Map([...promised].map(([id, revisions]) => [id, new Map(revisions)]));
      twin.#here.set(memberId, { ...here, promised: copy, unsure: new Map(unsure) });
    }
    return twin;
  }

  /**
   * Starts the app on what is in the phone's folder and in its key store. No run starts by itself.
   * `isSetAside`: their file does not open. Its member is there, reads so, and goes on in a new one.
   */
  async start({ isSetAside = false } = {}): Promise<void> {
    this.#isSeen = isSetAside;
    const app = openApp({
      folder: this.folder,
      clock: this.clock,
      build: this.build,
      trusts: this.trusts,
      isSeen: () => this.#isSeen,
      chance: () => this.chance(),
      afterBatches: this.checkIn,
      fetch: throughNetwork(STACK.at, {
        nextFault: (exchange) => this.#nextFault(exchange),
        onTheWay: (body) => this.onTheWay(body),
        onTheWayBack: (reply) => this.onTheWayBack(reply),
        leaving: (exchange) => this.exchanges.push(exchange),
        passed: (what) => this.passed(what),
      }),
    });
    this.#app = app;
    await app.local.check();
    this.#mustStillRun(app);
    const { protection } = app.local.state();
    assert.equal(protection, isSetAside ? 'set_aside' : 'open', 'what the first gate says');
    if (isSetAside) await app.local.carryOn();
  }

  #nextFault(exchange: Exchange): NetworkFault | null {
    const next = this.faults.shift();
    return next === undefined ? this.network(exchange) : next;
  }

  /** As a member does it, with the code that the server sent. */
  async signIn(mobile: string, readCode: () => string): Promise<void> {
    const { auth } = this.#running;
    await auth.requestCode(mobile);
    await auth.verifyCode(readCode());
    this.#isHere(auth, mobile);
  }

  /**
   * The file of who is at work here opens no more, because its key is gone. It is set aside, and
   * work goes on in a new one. Gives what brings the key back, before the next start.
   */
  async loseKey(): Promise<() => void> {
    const name = `dbkey.${this.app.memberId}`;
    const { keys } = this.folder;
    const key = keys.get(name) ?? '';
    await this.close();
    keys.delete(name);
    await this.start({ isSetAside: true });
    return () => void keys.set(name, key);
  }

  /**
   * A member signs in without a code by SMS: a new one, or one who was here before. Gives their ID.
   * Whoever was signed in is so no more, and their households stay.
   */
  async signInAs(memberId?: string): Promise<string> {
    const { auth, signIn } = this.#running;
    const known =
      memberId === undefined
        ? undefined
        : { member_id: memberId, mobile: this.#of(memberId).mobile };
    const entry = await register.signIn(auth.installId(), known);
    await signIn(entry);
    this.#isHere(auth, entry.mobile);
    this.tokenLasts = entry.access_expires_in;
    return entry.member_id;
  }

  #isHere(auth: Auth, mobile: string): void {
    const { memberId, device } = auth.state();
    if (memberId === null || device === null) throw new Error('Nobody has signed in.');
    const known = this.#here.get(memberId);
    this.#here.set(memberId, {
      ...{ mobile, deviceId: device.id, deviceCode: device.code },
      promised: known?.promised ?? new Map(),
      unsure: known?.unsure ?? new Map(),
    });
  }

  /** The member closes the app, with nothing under way. */
  async close(): Promise<void> {
    await this.quiet();
    await this.#end();
  }

  /** The system ends the app here and now. What is on the storage is what the next start finds. */
  async kill(): Promise<void> {
    try {
      this.folder.kill();
    } catch (error) {
      if (!(error instanceof Killed)) throw error;
    }
    if (this.#app !== null) await this.#end();
  }

  async #end(): Promise<void> {
    const app = this.#running;
    this.#app = null;
    this.#stop?.();
    this.#stop = null;
    this.clock.forget();
    await app.end();
  }

  get #running(): App {
    if (this.#app === null) throw new Error('The app does not run.');
    return this.#app;
  }

  /** What was asked of an app ends with it. It does not go on with the one that comes after it. */
  #mustStillRun(app: App): void {
    if (app !== this.#app) throw new Killed();
  }

  /** What the app has while it runs and somebody is signed in. */
  get app() {
    const { auth, local, ...others } = this.#running;
    const { memberId, device } = auth.state();
    const store = local.records();
    if (memberId === null || device === null || store === null) {
      throw new Error('Nobody is signed in here.');
    }
    return { ...others, auth, local, memberId, device, store };
  }

  /** By these the server knows this phone, one for each member who has signed in on it. */
  get deviceCodes(): readonly string[] {
    return [...this.#here.values()].map(({ deviceCode }) => deviceCode);
  }

  /** The seconds for which the token of the last sign-in is good. */
  tokenLasts = 0;

  /** The households of who is signed in for which Save has said that they are kept, in this order. */
  get saved(): readonly string[] {
    return [...this.#of(this.app.memberId).promised.keys()];
  }

  #of(memberId: string): Here {
    const here = this.#here.get(memberId);
    if (here === undefined) throw new Error(`${memberId} was never signed in here.`);
    return here;
  }

  /** Somebody has the app before them. From the first time on, it starts its runs by itself. */
  async comesToFront(): Promise<void> {
    this.#isSeen = true;
    const { triggers, comesToFront } = this.#running;
    if (this.#stop === null) this.#stop = triggers.start();
    else comesToFront(true);
    await this.quiet();
  }

  async leave(): Promise<void> {
    this.#isSeen = false;
    this.#running.comesToFront(false);
    await this.quiet();
  }

  /** The phone is on another network. */
  async networkChanges(): Promise<void> {
    this.#running.networkChanges();
    await this.quiet();
  }

  /** So long goes by, with every run that starts by itself in it. */
  pass(milliseconds: number): Promise<void> {
    return this.clock.pass(milliseconds, () => this.quiet());
  }

  /** Until no run is under way, and none that something has started stands before one. */
  async quiet(): Promise<void> {
    const app = this.#running;
    for (let turns = 0; turns < 10; turns += 1) {
      await turn();
      if (!app.engine.status().isRunning) continue;
      await app.engine.whenIdle();
      turns = 0;
    }
    this.#mustStillRun(app);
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
      const where = located(atHome, this.saved.length, at);
      await this.saveDraft(recordId, { answers, persons: {}, consent, ...where, atHome });
    }
  }

  /** A family of `tools/synthetic/`, through the pages of the form. Gives what the bytes say. */
  async enrol(family: string): Promise<RecordContent> {
    const { memberId, store } = this.app;
    const said = await enrolIn(store, family);
    const kept = await store.readRevision(said.record_id, 1);
    assert.ok(kept);
    this.#of(memberId).promised.set(said.record_id, new Map([[1, kept.hash]]));
    return said;
  }

  /** What Save says is kept, this phone holds the app to. */
  async saveDraft(recordId: string, final: FinalAnswers): Promise<Saved> {
    const { memberId, store } = this.app;
    const { promised, unsure } = this.#of(memberId);
    const form = await store.getDraft(recordId);
    if (form !== null) unsure.set(recordId, givenIn(form));
    const saved = await store.save(recordId, final);
    unsure.delete(recordId);
    const revisions = promised.get(recordId) ?? new Map<number, string>();
    promised.set(recordId, revisions.set(saved.rev, saved.hash));
    return saved;
  }

  /** A saved household opened again and saved with these answers, as its next revision. */
  async change(recordId: string, answers: Answers): Promise<Saved> {
    return this.saveForm(await this.openChange(recordId), answers);
  }

  /** What opens is all that the household said last. */
  async openChange(recordId: string): Promise<Draft> {
    const { store } = this.app;
    const draft = await store.openChangeDraft(recordId);
    const newest = await store.readRevision(recordId, draft.baseRev);
    const said = JSON.parse(new TextDecoder().decode(newest?.bytes)) as RecordContent;
    const { answers, persons, place, at_home: atHome, consent } = said;
    const wanted = { recordId, baseRev: said.rev, answers, persons, place, atHome };
    assert.deepEqual(givenIn(draft), { ...wanted, consentAt: consent.at }, recordId);
    return draft;
  }

  /** The change of a saved household is given up: its form goes, and nothing else. */
  async giveUpChange(recordId: string): Promise<void> {
    const { memberId, store } = this.app;
    this.#of(memberId).unsure.delete(recordId);
    await store.discardChangeDraft(recordId);
    assert.equal(await store.getDraft(recordId), null, `the change of ${recordId} is still open`);
  }

  /** The Save of a form as it stands, once these answers are written in it, as the form does it. */
  async saveForm({ recordId, ...said }: Draft, answers: Answers = {}): Promise<Saved> {
    for (const [code, answer] of Object.entries(answers)) {
      await this.app.store.putAnswer(recordId, null, code, answer);
    }
    const atHome = said.atHome ?? 'yes';
    // As the first Save had it: nobody looks a second time (S15).
    const where = finalLocation({ atHome, location: said.location });
    assert.ok(where);
    return this.saveDraft(recordId, {
      answers: { ...said.answers, ...answers },
      persons: {},
      consent: { at: said.consentAt ?? '', notice_version: 1 },
      ...where,
      atHome,
    });
  }

  /** The server fails in these ways for this phone, and for no other. */
  serverFails(...switches: readonly Omit<Switch, 'device_code'>[]): Promise<void> {
    const { code } = this.app.device;
    return failWith(switches.map((one) => ({ ...one, device_code: code })));
  }

  /** One run of the engine, and what the server said in it. A busy server is waited for first. */
  async sync(): Promise<Run & { readonly answers: Counts }> {
    const { engine } = this.app;
    const { paused, nextRunAt } = engine.status();
    if (paused === 'server_busy' && nextRunAt !== null) {
      await this.pass(Math.max(0, Date.parse(nextRunAt) - this.clock.now().getTime()));
    }
    const before = this.exchanges.length;
    const run = await engine.run('sync_now');
    if (run === null) throw new Error('No run was started.');
    return { ...run, answers: counted(answersIn(this.exchanges.slice(before))) };
  }

  /** The very households of one request once more, past the engine. */
  async sendAgain({ body }: Exchange): Promise<readonly Answered[]> {
    const { items } = JSON.parse(body) as { items: SentRecord[] };
    const said = await this.app.transport.send(this.app.memberId, 'session', items);
    return (said as { items: Answered[] }).items;
  }

  /** The next run, with nothing in its way: every household gets through, with these answers. */
  async sendsTheRest(expected: Counts): Promise<void> {
    const { ending, answers } = await this.sync();
    assert.deepEqual({ ending, answers }, { ending: 'all_sent', answers: expected });
    const { size } = this.#of(this.app.memberId).promised;
    await this.mustHold({ received: size, onServer: size });
  }

  /** What stands in the one in which they are at work. */
  async rows(memberId = this.app.memberId): Promise<Rows> {
    const [current] = await filesOf(this.folder, memberId);
    if (current?.name !== currentName(memberId)) throw new Error('Their file does not open.');
    return current;
  }

  /** The households as they stand on the phone. */
  async records(memberId = this.app.memberId): Promise<readonly OnPhone[]> {
    return (await filesOf(this.folder, memberId)).flatMap(householdsIn);
  }

  /** So many households in each state on the phone, so many on the server, and nothing amiss. */
  async mustHold(
    { saved = 0, received = 0, held = 0, onServer }: Holding,
    memberId = this.app.memberId,
  ): Promise<void> {
    const { stored, states } = await this.mustBeWhole(memberId);
    assert.deepEqual({ ...states, onServer: stored }, { saved, received, held, onServer });
  }

  /**
   * The check after every step, whatever happened: all that was ever saved is on the phone with
   * its right hash, counts as sent only with the server's own receipt, and stands on the server
   * once or, where it still waits, once or not at all.
   */
  async mustBeWhole(memberId = this.app.memberId) {
    const { deviceId, promised, unsure } = this.#of(memberId);
    const files = await filesOf(this.folder, memberId);
    const records = files.flatMap(householdsIn);
    const forms = files.flatMap(formsIn);
    const cutOff = unsure.size;
    for (const [id, form] of unsure) {
      const revisions = records.find((one) => one.id === id)?.revisions ?? {};
      const isSaved = Object.keys(revisions).length > (promised.get(id)?.size ?? 0);
      // With every word or not at all, and never in both places or in neither.
      const stands = forms.filter(({ recordId }) => recordId === id);
      assert.deepEqual(stands, isSaved ? [] : [form], `${id}, whose Save was cut off`);
    }
    for (const { id, revisions } of records.filter((one) => unsure.has(one.id))) {
      // Its app has ended, so what is found now is all that there will ever be, and stays as well.
      for (const [rev, hash] of promised.get(id) ?? []) assert.equal(revisions[rev], hash, id);
      const found = Object.entries(revisions).map(([rev, hash]) => [Number(rev), hash] as const);
      promised.set(id, new Map(found));
    }
    unsure.clear();
    assert.deepEqual(new Set(records.map(({ id }) => id)), new Set(promised.keys()));
    for (const { id, state, revisions } of records) {
      // Only what the server has just signed for, and has in a copy, is ever let go.
      const kept = state === 'trimmed' ? [] : (promised.get(id) ?? []);
      assert.deepEqual(revisions, Object.fromEntries(kept), id);
    }
    files.forEach(mustAgree);
    if (this.app.memberId === memberId) {
      const { looked, wrong } = await this.app.store.verifyAllHashes();
      assert.deepEqual({ looked, wrong }, { looked: files[0]?.revisions.length, wrong: [] });
    }
    const { stored, problems } = await register.compare(deviceId, records);
    assert.deepEqual(problems, []);
    const sent = records.filter(({ state }) => state !== 'saved');
    const held = sent.filter(({ hold_reason: reason }) => reason !== null).length;
    const states = {
      saved: records.length - sent.length,
      received: sent.length - held,
      held,
    };
    const stuck = files.flatMap((file) => file.records).filter((one) => one['stuck'] === 1).length;
    return { stored, states, stuck, cutOff };
  }
}
