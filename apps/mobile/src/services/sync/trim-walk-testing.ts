import { rmSync } from 'node:fs';

import { isInLedger } from '@/services/record-store/known-ledger';
import { rowsOf, saveAny, saveChange } from '@/services/record-store/testing';
import type { Receipt, ResendInstruction, SecuredMarker } from '@/services/record-store/types';
import { failing, PhoneFolder } from '@/storage/node/phone';

import { generate, PART, type Step } from '../../../../../tools/fault-injection/generator/generate';

import type { CheckinAnswer } from './answer-part';
import { lostTrimmed, markersIn } from './checkin-markers';
import { newId, openToCheckIn } from './checkin-testing';
import { FakeServer } from './testing';
import {
  checkIn,
  DAY,
  heldFor,
  HOUR,
  instructionFor,
  markerFor,
  MINUTE,
  type Exchange,
} from './trim-testing';

/**
 * A thousand walks (criterion A4), and so many steps in each before all is quiet. They stand in five
 * files, so that a machine with more than one core takes them side by side.
 */
const WALKS_IN_A_FILE = 1000 / 5;
const STEPS = 24;
/** A sending or a check-in has about so many steps of the storage, and one trim so many of these. */
const LONGEST = { act: 60, trim: 24 } as const;
const FULL = 13;

/** What becomes of an answer on its way. The first word says which part of it is not the server's. */
const SPOILT = [
  ...['held is missing', 'held is not signed', 'held is of the time before', 'held is of nobody'],
  ...['marker is of nobody', 'marker is a stand-in', 'marker is of the time before'],
  ...['instruction is withheld', 'instruction is of nobody', 'nothing arrives'],
] as const;
type Spoilt = (typeof SPOILT)[number] | 'nothing';

/** What can happen to a phone and to its server. A `PART` says to which one of those that are there. */
const KINDS = {
  save: { often: 5 },
  change: { often: 1, with: { of: PART } },
  openChange: { often: 1, with: { of: PART } },
  closeChange: { often: 1 },
  send: { often: 5, with: { reply: ['comes', 'comes', 'comes', 'is lost', 'says held'] } },
  checkIn: { often: 6, with: { spoilt: [...Array<'nothing'>(10).fill('nothing'), ...SPOILT] } },
  /** What the server takes in from other phones. */
  others: { often: 1, with: { count: [1, 2, 3] } },
  /** The nightly copy off the server's site, read back. Its marker goes to the phones. */
  copy: { often: 5 },
  /** The server is put back to one of its copies, and says so. */
  restore: { often: 1, with: { of: PART } },
  /** Its last entries are gone, and nobody knows. */
  loses: { often: 1, with: { last: [1, 1, 2] } },
  /** Time goes by for the server and for the phone. */
  passes: { often: 5, with: { hours: [1, 24, 48, 7 * 24 - 1, 7 * 24, 40 * 24] } },
  /** Another machine answers, whose clock is behind. */
  serverClock: { often: 1, with: { behind: [MINUTE, HOUR, DAY] } },
  phoneClock: { often: 1, with: { days: [-9000, -30, 30, 9000] } },
  /** The app is ended at one step of the next sending or check-in, or of the next trim. */
  end: { often: 2, with: { at: PART, of: ['act', 'trim'] } },
  /** The same, and there the phone is full. */
  full: { often: 1, with: { at: PART, of: ['act', 'trim'] } },
  restart: { often: 1 },
} as const;
type What = Step<typeof KINDS>;

/** What all walks have come by. A walk that never meets a trouble proves nothing of it. */
const met = {
  ...{ held: 0, trimmed: 0, sentAgain: 0, notHeld: 0, lostAfterTrim: 0 },
  ...{ changesNotSent: 0, changesOpen: 0 },
  ...{ end: 0, endedInTrim: 0, full: 0, behind: 0, losses: 0 },
  ...{ restores: 0, behindAnEarlierRestore: 0, twoAtOnce: 0, withheld: 0 },
};

interface Household {
  readonly id: string;
  readonly state: string;
  readonly latestRev: number;
  readonly receivedRev: number | null;
  readonly notSent: boolean;
}

interface Copy {
  /** The epoch in which it was made, and the last entry in it. */
  readonly epoch: number;
  readonly head: number;
  readonly stored: FakeServer['stored'];
}

/** One phone and its server, and all that somebody knows who saw every Save and every answer. */
export async function begin() {
  const phone = new PhoneFolder();
  const server = new FakeServer();
  let app = await openToCheckIn(phone, { server });
  /** The bytes of every revision that was saved, by household and number. */
  const saved = new Map<string, string>();
  /** The households of which a change is open. */
  const changing = new Set<string>();
  /** As the phone had them after the last step. */
  let before = new Map<string, Household>();

  const copies: Copy[] = [];
  const instructions: ResendInstruction[] = [];
  /** Which copy each marker tells of. The last two were given to the phones. */
  const copyOf = new Map<SecuredMarker | null | undefined, Copy>();
  let marker: SecuredMarker | null = null;
  let markerBefore: SecuredMarker | null = null;
  let heldBefore: CheckinAnswer['held'];
  /** The last number that the ledger has ever given, before any loss. */
  let highest = 1000;
  let hasLostUnseen = false;

  /** The clock of the server from its first answer on, and the latest time that the phone has heard. */
  let time = 0;
  let behind = 0;
  let heard = 0;
  /** When the phone took each for secured, by the clock of the server. */
  const securedAt = new Map<string, number>();
  let trouble: Extract<What, { readonly kind: 'end' | 'full' }> | null = null;

  const movePhoneClock = (by: number) =>
    void (app.clock.time = new Date(app.clock.time.getTime() + by));
  function pass(by: number): void {
    time += by;
    movePhoneClock(by);
  }
  async function openAgain(): Promise<void> {
    const { time: phoneTime } = app.clock;
    app = await openToCheckIn(phone, { server });
    app.clock.time = phoneTime;
  }

  const floorsUpTo = (epoch: number) =>
    Object.fromEntries(
      instructions
        .filter((one) => one.ledger_epoch <= epoch)
        .map((one) => [one.ledger_epoch, one.floor]),
    );
  // An entry that a later copy brought back stands above the floor of a restore between. The server
  // signs its receipt again for the epoch of now, because no phone may believe the first one.
  server.receipt = (receipt) =>
    isInLedger(receipt, { ledgerEpoch: server.epoch, floors: floorsUpTo(server.epoch) })
      ? receipt
      : { ...receipt, ledger_epoch: server.epoch };

  /** What one step did to the phone, against everything that is known. */
  async function look(answer: CheckinAnswer | null = null, spoilt: Spoilt = 'nothing') {
    const { records, revisions, status } = await rowsOf(app.member);
    const now = new Map(
      records.map((row): [string, Household] => [
        String(row['id']),
        {
          ...{ id: String(row['id']), state: String(row['state']) },
          ...{ latestRev: Number(row['latest_rev']), notSent: row['change_not_sent'] === 1 },
          receivedRev: row['received_rev'] as number | null,
        },
      ]),
    );
    expect([...before.keys()].filter((id) => !now.has(id))).toEqual([]);
    // Every revision of every household stands there as it was saved, or the household is trimmed.
    const isWhole = (name: string) => now.get(name.split(' ')[0] ?? '')?.state !== 'trimmed';
    expect(
      Object.fromEntries(
        revisions.map(({ record_id: id, rev, bytes }) => [
          `${String(id)} ${String(rev)}`,
          Buffer.from(bytes as Uint8Array).toString('hex'),
        ]),
      ),
    ).toEqual(Object.fromEntries([...saved].filter(([name]) => isWhole(name))));
    const epoch = Number(status['ledger_epoch'] ?? 1);
    expect(JSON.parse(String(status['epoch_floors'] ?? '{}'))).toEqual(floorsUpTo(epoch));

    const said = answer === null ? 0 : Date.parse(answer.server_time);
    heard = Math.max(heard, said);
    for (const one of now.values()) {
      const { id, state, receivedRev } = one;
      const was = before.get(id);
      // Whatever goes again, it is the revision that the server had.
      expect([id, was?.receivedRev ?? receivedRev]).toEqual([id, receivedRev]);
      if (state === was?.state) continue;
      const bytes = saved.get(`${id} ${receivedRev}`);
      const isIn = (stored: FakeServer['stored'] | undefined) =>
        stored?.get(id)?.bytes.toString('hex') === bytes;
      if (state === 'received' || state === 'held') {
        expect([id, isIn(server.stored)]).toEqual([id, true]);
        met.held += Number(state === 'held');
      } else if (state === 'secured') {
        // It is in the very copy that the marker tells of. Only where entries were lost and nobody
        // knew, another household can stand under its number.
        const copy = copyOf.get(answer?.secured);
        expect([id, copy !== undefined, hasLostUnseen || isIn(copy?.stored)]).toEqual([
          ...[id, true, true],
        ]);
        securedAt.set(id, said);
      } else if (state === 'trimmed') {
        // In this very answer the server has signed that it holds it, and it does, byte for byte.
        const isSigned = answer !== null && !spoilt.startsWith('held');
        expect([id, isSigned, isIn(server.stored)]).toEqual([id, true, true]);
        expect(heard - (securedAt.get(id) ?? Infinity)).toBeGreaterThanOrEqual(7 * DAY);
        // Nothing of it stood on this phone alone.
        expect([id, one.latestRev, one.notSent, changing.has(id)]).toEqual([
          ...[id, receivedRev, false, false],
        ]);
        met.trimmed += 1;
      } else if (was !== undefined) {
        securedAt.delete(id);
        met.sentAgain += 1;
      }
    }
    before = now;
  }

  const oneOf = (part: number, is: (one: Household) => boolean): Household | undefined => {
    const all = [...before.values()].filter((one) => is(one) && !changing.has(one.id));
    return all[Math.floor(part * all.length)];
  };
  async function noteSaved(id: string, rev: number): Promise<void> {
    const { revisions } = await rowsOf(app.member);
    const row = revisions.find((one) => one['record_id'] === id && one['rev'] === rev);
    saved.set(`${id} ${rev}`, Buffer.from(row?.['bytes'] as Uint8Array).toString('hex'));
    await look();
  }

  /** The app is ended at one step of it and starts again, or the phone is full there. */
  async function throughTrouble(work: () => Promise<unknown>): Promise<void> {
    const now = trouble;
    let left = now === null ? Infinity : 1 + Math.floor(now.at * LONGEST[now.of]);
    let isInTrim = false;
    phone.fault = (step) => {
      isInTrim ||= step.includes('trim_permit');
      if (now === null || (now.of === 'trim' && !isInTrim)) return;
      trouble = null;
      left -= 1;
      if (left !== 0) return;
      met[now.kind] += 1;
      met.endedInTrim += Number(now.kind === 'end' && isInTrim);
      if (now.kind === 'end') phone.kill();
      failing(/./, FULL)(step);
    };
    await work().catch((error: unknown) => {
      if (now === null) throw error;
    });
    phone.fault = () => undefined;
    if (now?.kind === 'end' && left <= 0) await openAgain();
  }

  async function hear(spoilt: Spoilt = 'nothing'): Promise<void> {
    if (spoilt === 'nothing arrives') return;
    const { epoch, securedUpTo } = await markersIn(app.member.database);
    const resend = instructions.filter((one) => one.ledger_epoch > epoch);
    const isNews = marker !== null && (resend.length > 0 || marker.secured_up_to > securedUpTo);
    const lostBefore = await lostTrimmed(app.member.database);
    const nobody = { ...server.current, secret: new Uint8Array(32).fill(7) };
    const all = { ledger_epoch: server.epoch };

    let delivered: CheckinAnswer | null = null;
    const spoil: Exchange['spoil'] = (given, asked) => {
      const answer = { ...given, resend, ...(isNews && { secured: marker }) };
      const as: Partial<Record<Spoilt, () => Partial<CheckinAnswer>>> = {
        'held is missing': () => ({ held: null }),
        'held is not signed': () => ({ held: answer.held && { ...answer.held, signature: '' } }),
        'held is of the time before': () => ({ held: heldBefore }),
        'held is of nobody': () => ({ held: heldFor(nobody, given.server_time, asked) }),
        'marker is of nobody': () => ({ secured: markerFor(nobody, 9000, all) }),
        'marker is a stand-in': () => ({
          secured: markerFor(server.current, 9000, { ...all, source: 'standin' }),
        }),
        'marker is of the time before': () => ({ secured: markerBefore }),
        'instruction is withheld': () => ({ resend: resend.slice(1) }),
        'instruction is of nobody': () => ({
          resend: [...resend, instructionFor(nobody, server.epoch + 1, 1000)],
        }),
      };
      delivered = { ...answer, ...as[spoilt]?.() };
      heldBefore = answer.held ?? heldBefore;
      return delivered;
    };
    met.withheld += Number(spoilt === 'instruction is withheld' && resend.length > 0);
    met.twoAtOnce += Number(resend.length > 1);
    let changed: readonly string[] = [];
    await throughTrouble(async () => {
      ({ changed } = await checkIn(app, Math.max(0, time - behind), { spoil }));
    });
    met.lostAfterTrim += (await lostTrimmed(app.member.database)).length - lostBefore.length;
    met.notHeld += Number(resend.length === 0 && changed.includes('saved'));
    await look(delivered, spoilt);
    pass(MINUTE);
  }

  async function send(reply: 'comes' | 'is lost' | 'says held' = 'comes'): Promise<void> {
    const { epoch } = await markersIn(app.member.database);
    // Without its instruction the phone takes no receipt of an epoch.
    const mayFail = trouble !== null || reply === 'is lost' || epoch < server.epoch;
    server.leaving = () => {
      if (reply === 'is lost') throw new TypeError();
    };
    await throughTrouble(() =>
      app.send({ isSessionOver: reply === 'says held' }).catch((error: unknown) => {
        if (!mayFail) throw error;
      }),
    );
    server.leaving = () => undefined;
    await look();
  }

  const headNow = () => 1000 + server.stored.size;
  function others(count: number): void {
    for (let more = count; more > 0; more -= 1) {
      const receipt = { ledger_no: headNow() + 1, ledger_epoch: server.epoch } as Receipt;
      const one = { bytes: Buffer.of(), rev: 1, holdReason: undefined, receipt };
      server.stored.set(newId(), one);
    }
  }
  /** Of what the server holds now. A marker never goes down within an epoch. */
  function copy(): void {
    const made = { epoch: server.epoch, head: headNow(), stored: new Map(server.stored) };
    copies.push(made);
    if (made.head <= (marker?.secured_up_to ?? 1000)) return;
    markerBefore = marker ?? markerBefore;
    marker = markerFor(server.current, made.head, { ledger_epoch: server.epoch });
    copyOf.set(marker, made);
  }
  function restore(of: number): void {
    const from = copies[Math.floor(of * copies.length)];
    if (from === undefined) return;
    highest = Math.max(highest, headNow());
    server.stored.clear();
    for (const [id, one] of from.stored) server.stored.set(id, one);
    // An epoch that this takes away counts too: from its floor on it had entries of its own.
    const removed = instructions.filter((one) => one.ledger_epoch > from.epoch);
    const floor = Math.min(from.head, ...removed.map((one) => one.floor));
    server.epoch += 1;
    instructions.push(instructionFor(server.current, server.epoch, floor));
    [markerBefore, marker] = [marker ?? markerBefore, null];
    met.restores += 1;
    met.behindAnEarlierRestore += Number(floor < from.head);
  }

  async function take(step: What): Promise<void> {
    switch (step.kind) {
      case 'save': {
        const { recordId, rev } = await saveAny(app.store);
        return noteSaved(recordId, rev);
      }
      case 'change': {
        // The server can have it already, where its reply was lost.
        const one = oneOf(step.of, ({ state }) => state === 'saved');
        if (one === undefined) return;
        const { rev } = await saveChange(app.member, one.id);
        return noteSaved(one.id, rev);
      }
      case 'openChange': {
        const one = oneOf(step.of, ({ state }) => state !== 'trimmed');
        if (one === undefined) return;
        changing.add(one.id);
        const opens = `INSERT INTO draft
          (record_id, base_rev, form_version, step, answers, created_at, updated_at)
          VALUES (?, ?, 1, 'review', '{}', 't', 't')`;
        return app.member.database.write(({ run }) => run(opens, one.id, one.latestRev));
      }
      case 'closeChange':
        for (const id of changing) await app.store.discardChangeDraft(id);
        return changing.clear();
      case 'send':
        return send(step.reply);
      case 'checkIn':
        return hear(step.spoilt);
      case 'others':
        return others(step.count);
      case 'copy':
        return copy();
      case 'restore':
        return restore(step.of);
      case 'loses': {
        highest = Math.max(highest, headNow());
        const last = [...server.stored.keys()].slice(-step.last);
        last.forEach((id) => server.stored.delete(id));
        hasLostUnseen ||= last.length > 0;
        met.losses += last.length;
        return;
      }
      case 'passes':
        pass(step.hours * HOUR);
        behind = 0;
        return;
      case 'serverClock':
        behind = step.behind;
        met.behind += 1;
        return;
      case 'phoneClock':
        return movePhoneClock(step.days * DAY);
      case 'end':
      case 'full':
        trouble = step;
        return;
      case 'restart':
        await app.member.database.close();
        return openAgain();
    }
  }

  /**
   * Nothing new comes in between any more, only the last trouble if it has not come yet. Then every
   * household goes seven days after it is safe, and one of which a change is open once that is over.
   */
  async function quietly(): Promise<void> {
    behind = 0;
    const left = () =>
      [...before.values()].filter(({ state, notSent }) => state !== 'trimmed' && !notSent);
    // Once more for each that the server had lost unseen: the phone hears of it when it is due.
    for (let round = 0; round < 4 && (round === 0 || left().length > 0); round += 1) {
      await hear();
      await send();
      // The ledger goes on past every number that it has ever given, and the next copy with it.
      highest = Math.max(highest, headNow());
      others(highest + 1 - headNow());
      copy();
      await hear();
      const safe = left().filter(({ id, state }) => state === 'secured' && !changing.has(id));
      pass(7 * DAY - HOUR);
      await hear();
      await hear();
      pass(HOUR);
      // The phone hears the time, asks for what is due, and does the rest after a trouble.
      for (let times = 0; times < 3; times += 1) await hear();
      expect(safe.filter(({ id }) => before.get(id)?.state === 'secured')).toEqual([]);
      met.changesOpen += changing.size;
      await take({ kind: 'closeChange' });
    }
    expect(left()).toEqual([]);
    for (const { id, state, notSent } of before.values()) {
      if (notSent) expect([id, state]).toEqual([id, 'secured']);
      met.changesNotSent += Number(notSent);
    }
  }

  const lost = () => lostTrimmed(app.member.database);
  /** What the phone has let go, and a restore then takes from the server, the phone can still name. */
  async function backTo(of: number): Promise<void> {
    if (hasLostUnseen) return;
    restore(of);
    await hear();
    const trimmed = [...before.values()].filter(({ state }) => state === 'trimmed');
    const gone = trimmed.map(({ id }) => id).filter((id) => !server.stored.has(id));
    expect(await lost()).toEqual(expect.arrayContaining(gone));
  }

  return {
    ...{ take, quietly, backTo, lost },
    /** The phone's households, in the order in which they were saved. */
    households: (): readonly Household[] => [...before.values()],
    async end() {
      await app.member.database.close();
      rmSync(phone.folder, { recursive: true, force: true });
    },
  };
}

/** The walks of one of the five files, from its first seed on. */
export function walksOf(file: 1 | 2 | 3 | 4 | 5): void {
  it.each(
    Array.from({ length: WALKS_IN_A_FILE }, (_, at) => (file - 1) * WALKS_IN_A_FILE + at + 1),
  )(
    'whatever comes, each household goes seven days after it is safe, and none before (seed %i)',
    async (seed) => {
      const steps = generate(seed, STEPS, KINDS);
      const world = await begin();
      let taken = 0;
      try {
        for (const step of steps) {
          taken += 1;
          await world.take(step);
        }
        await world.quietly();
        await world.backTo((seed % 7) / 7);
      } catch (error) {
        const done = steps.slice(0, taken).map((step) => JSON.stringify(step));
        throw new Error(`After ${done.join(' ')}`, { cause: error });
      }
      await world.end();
    },
  );

  it('the walks have met every trouble that they are there for', () => {
    for (const [what, times] of Object.entries(met)) {
      expect([what, times > 0]).toEqual([what, true]);
    }
  });
}
