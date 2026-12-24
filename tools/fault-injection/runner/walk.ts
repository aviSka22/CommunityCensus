/** What each step of a generated walk does to a phone, and what has to be true wherever it ends. */
import assert from 'node:assert/strict';

import { RecordStoreError, type RecordStoreTrouble } from '@/services/record-store/store';
import { failing } from '@/storage/node/phone';

import { generate, PART, type Kinds, type Step } from '../generator/generate';
import type { NetworkFault } from '../transport-faults';

import { HOUSEHOLDS_20 } from './households';
import { batchesIn, TestPhone } from './phone';
import { register, type Change } from './register';
import { failFor, type Switch } from './stack';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** With its random part, no wait of the engine is longer. One that is stuck goes once an hour. */
const LONGEST_WAIT = 72 * MINUTE;

/** What is not as it should be, until another step says something else. */
type Trouble =
  | { readonly network: NetworkFault }
  | { readonly server: Omit<Switch, 'count' | 'device_code' | 'record_ids'> }
  /** The server does not take one household in four, for this reason. */
  | { readonly ofSome: NonNullable<Switch['reason']> }
  | { readonly member: Change }
  | { readonly storage: 'full' }
  | { readonly none: true };

const TROUBLES: readonly Trouble[] = [
  ...Array<Trouble>(8).fill({ none: true }),
  ...(['no-connection', 'lost-while-sending', 'cut-before-reply', 'partial-reply'] as const).map(
    (network) => ({ network }),
  ),
  ...(
    [
      ...['fail_before_commit', 'drop_reply_after_commit', 'busy', 'http_500', 'old_epoch'],
      ...['corrupt_signature', 'wrong_receipt_hash', 'wrong_receipt_id', 'unknown_key'],
    ] as const
  ).map((name) => ({ server: { name: name as Switch['name'] } })),
  { server: { name: 'cut_after_answers', after_answers: 1 } },
  ...(['busy', 'hash_mismatch', 'sign_in', 'too_large'] as const).map((ofSome) => ({ ofSome })),
  ...(['session_run_out', 'session_over', 'switched_off', 'frozen'] as const).map((member) => ({
    member,
  })),
  { storage: 'full' },
];

/** Whoever has more kinds adds them to these, and what they do to `ACTS`. */
export const KINDS = {
  save: { often: 6, with: { household: PART } },
  change: { often: 4, with: { of: PART, isSaved: [true, true, false] } },
  'discard change': { often: 1, with: { of: PART } },
  /** Not waited for, whatever comes next falls into the run. */
  sync: { often: 4, with: { isWaitedFor: [true, false, false] } },
  fault: { often: 4, with: { trouble: TROUBLES } },
  /** Before one of the next hundred steps of the app on its storage, whatever it does then. */
  kill: { often: 2, with: { after: PART } },
  restart: { often: 1 },
  'clock jump': { often: 1, with: { by: [-3 * 365 * DAY, -DAY, -HOUR, HOUR, 30 * DAY] } },
  'time passes': { often: 2, with: { for: [SECOND, 30 * SECOND, 2 * MINUTE, 11 * MINUTE, HOUR] } },
  'sign in': { often: 1, with: { as: [0, 1] } },
} as const satisfies Kinds;

export type Acts<K extends Kinds> = {
  readonly [Name in keyof K]: (step: Step<K, Name>, walk: Walk) => Promise<unknown>;
};

const pick = <T>(from: readonly T[], part: number): T | undefined =>
  from[Math.floor(part * from.length)];

/** What the app may say to somebody who saves or changes a household. The rest is a fault. */
const MAY_SAY: ReadonlySet<RecordStoreTrouble> = new Set(['sending', 'not_saved', 'already_open']);

export class Walk {
  readonly phone: TestPhone;
  /** Who has signed in here. The first two share the phone. */
  readonly members: string[] = [];
  isFull = false;
  /** How often the app was ended by the system. */
  kills = 0;
  /** Households that were stuck, each time that somebody looked. At the end none is any more. */
  stuck = 0;
  /** Saves that did not come to their end, by the time that somebody looked. */
  cutOff = 0;
  #life = { isOver: false };
  /** Steps of the app on its storage until it is ended. */
  #left = Infinity;
  /** What this test does itself is not what the kill is meant for. */
  #isSpared = false;
  #ends: () => void = () => undefined;

  private constructor(phone: TestPhone) {
    this.phone = phone;
    this.members.push(phone.app.memberId);
    phone.folder.fault = (step) => this.#hear(step);
  }

  static async begin(): Promise<Walk> {
    const walk = new Walk(await TestPhone.with([]));
    await walk.phone.comesToFront();
    return walk;
  }

  #hear(step: string): void {
    if (this.#isSpared) return;
    this.#left -= 1;
    if (this.#left < 0) {
      this.#left = Infinity;
      this.#life.isOver = true;
      this.kills += 1;
      this.#ends();
      this.phone.folder.kill();
    }
    if (this.isFull) {
      failing(/^member-.*(INSERT INTO (receipt|sync_attempt|revision)|UPDATE record)/, 13)(step);
    }
  }

  endsAfter(steps: number): void {
    this.#left = steps;
  }

  /** Null where the app refuses it, as it may. */
  refused = (error: unknown): null => {
    const isRefusal =
      error instanceof RecordStoreError &&
      (MAY_SAY.has(error.trouble) || (this.isFull && error.trouble === 'storage_full'));
    if (isRefusal) return null;
    throw error;
  };

  /** Without a kill in it. */
  async spared<T>(act: () => Promise<T>): Promise<T> {
    this.#isSpared = true;
    try {
      return await act();
    } finally {
      this.#isSpared = false;
    }
  }

  /** One step. Where the app was ended in it, all is looked at, and the app starts again. */
  async take(act: () => Promise<unknown>): Promise<void> {
    const life = this.#life;
    const ended = new Promise<void>((resolve) => (this.#ends = resolve));
    const done = act().catch((error: unknown) => {
      if (!life.isOver) throw error;
    });
    await Promise.race([done, ended]);
    await new Promise((resolve) => setImmediate(resolve));
    if (!life.isOver) return;
    await this.spared(async () => {
      await this.phone.kill();
      this.#life = { isOver: false };
      await this.phone.start();
      await this.look();
    });
    this.comesToFront();
  }

  /** Nobody waits for what the app then does. */
  comesToFront(): void {
    // Where the app ends before that is over, the step in which it does says so.
    void this.phone.comesToFront().catch(() => undefined);
  }

  /** Member number 0 or 1 signs in, whoever is here now. */
  signIn(number: number): Promise<unknown> {
    return this.spared(async () => {
      const known = this.members[number];
      if (known !== undefined) await register.change(known, 'active');
      this.members[number] = await this.phone.signInAs(known);
    });
  }

  /** Nothing is lost, doubled or said wrongly, of whichever member. */
  async look() {
    const states = { saved: 0, received: 0, held: 0, stored: 0 };
    for (const member of this.members) {
      const found = await this.phone.mustBeWhole(member);
      states.saved += found.states.saved;
      states.received += found.states.received;
      states.held += found.states.held;
      states.stored += found.stored;
      this.stuck += found.stuck;
      this.cutOff += found.cutOff;
    }
    return states;
  }
}

export const ACTS: Acts<typeof KINDS> = {
  async save({ household }, { phone, refused }) {
    const one = pick(HOUSEHOLDS_20, household);
    if (one !== undefined) await phone.save([one]).catch(refused);
  },
  async change({ of, isSaved }, { phone, refused }) {
    const id = pick(phone.saved, of);
    if (id === undefined) return;
    const draft = await phone.openChange(id).catch(refused);
    if (draft === null || !isSaved) return;
    await phone.saveForm(draft, { head_name: `ಬದಲು ${draft.baseRev}` }).catch(refused);
  },
  async 'discard change'({ of }, { phone }) {
    const { store } = phone.app;
    const open = (await store.listDrafts()).filter(({ baseRev }) => baseRev > 0);
    const draft = pick(open, of);
    if (draft !== undefined) await phone.giveUpChange(draft.recordId);
  },
  async sync({ isWaitedFor }, { phone }) {
    void phone.app.triggers.syncNow();
    if (isWaitedFor) await phone.quiet();
  },
  async fault({ trouble }, walk) {
    const { phone } = walk;
    phone.network = () => ('network' in trouble ? trouble.network : null);
    walk.isFull = 'storage' in trouble;
    const count = 1000;
    const some = phone.saved.filter((_, at) => at % 4 === 1).slice(-20);
    const switches: Omit<Switch, 'device_code'>[] = [];
    if ('server' in trouble) switches.push({ ...trouble.server, count });
    if ('ofSome' in trouble && some.length > 0) {
      const { ofSome: reason } = trouble;
      switches.push({ name: 'item_try_later', count, record_ids: some, reason });
    }
    await failFor(phone.app.device.code, switches);
    if ('member' in trouble) await register.change(phone.app.memberId, trouble.member);
  },
  async kill({ after }, walk) {
    walk.endsAfter(Math.floor(after * 100));
  },
  async restart(_step, walk) {
    await walk.phone.close();
    await walk.phone.start();
    walk.comesToFront();
  },
  async 'clock jump'({ by }, { phone }) {
    phone.clock.set(phone.clock.now().getTime() + by);
  },
  'time passes': (step, { phone }) => phone.pass(step.for),
  'sign in': ({ as }, walk) => walk.signIn(as),
};

/**
 * What waits goes also while its member is not signed in (PA-34), but for a household whose change
 * is open: only its own member can end that.
 */
async function othersHaveGone({ phone, members }: Walk): Promise<void> {
  for (const member of members.filter((one) => one !== phone.app.memberId)) {
    const { records, drafts } = await phone.rows(member);
    const open = drafts.map((one) => one['record_id']);
    const left = records.filter(({ id, state }) => state === 'saved' && !open.includes(id));
    const ids = left.map(({ id }) => id);
    assert.deepEqual(ids, [], `these of ${member} wait until that member signs in`);
  }
}

/** Every trouble is over, and each member has the phone once more, so that all is sent. */
async function allIsWell(walk: Walk): Promise<void> {
  const { phone, members } = walk;
  walk.endsAfter(Infinity);
  // The app may have been ended after the last step.
  await walk.take(() => Promise.resolve());
  walk.isFull = false;
  phone.network = () => null;
  for (const code of phone.deviceCodes) await failFor(code, []);
  for (const number of members.keys()) {
    await walk.signIn(number);
    const { store } = phone.app;
    for (const draft of await store.listDrafts()) {
      if (draft.baseRev > 0) await phone.saveForm(draft, { head_name: 'ಕೊನೆಯ ಬದಲು' });
      // The place comes last: this form was filled in, and its member taps Save again.
      else if (draft.place !== null) await phone.saveForm(draft);
    }
    await phone.quiet();
    await phone.pass(LONGEST_WAIT);
    await othersHaveGone(walk);
  }
  const { saved, received, held, stored } = await walk.look();
  assert.deepEqual({ saved, stored }, { saved: 0, stored: received + held });
}

/** The walk of this seed, with everything that was found at its end. */
export async function takeWalk<const K extends Kinds>(
  seed: number,
  length: number,
  kinds: K,
  acts: Acts<K>,
): Promise<Walk> {
  const walk = await Walk.begin();
  let at = 0;
  let step: Step<K> | null = null;
  try {
    for (step of generate(seed, length, kinds)) {
      const now = step;
      at += 1;
      await walk.take(() => acts[now.kind](now as never, walk));
    }
    step = null;
    await allIsWell(walk);
    for (const { on, ids } of batchesIn(walk.phone.exchanges)) {
      assert.ok(on === 'session' || on === 'credential', on);
      assert.ok(ids.length <= 20 && new Set(ids).size === ids.length);
    }
  } catch (error) {
    const where = step === null ? 'when all was well again' : JSON.stringify(step);
    throw new Error(`WALK_SEED=${seed}, step ${at} of ${length}: ${where}`, { cause: error });
  }
  return walk;
}
