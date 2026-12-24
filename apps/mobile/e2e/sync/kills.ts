/**
 * The flows that end the app while it sends: at any moment of that (S09), and, each a hundred times,
 * while a request is on its way and while its receipts are written (S16).
 */
import { createHash, randomInt } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';

import { tapAndKill } from '../form/phone.ts';
import type { Spot } from '../form/said.ts';

import {
  enterUntil,
  look,
  messageOf,
  ready,
  sendTheRest,
  setting,
  TWENTY,
  until,
  type Check,
  type Run,
} from './check.ts';
import { fateOf, keptOfTheLast, type Both, type Fate } from './holdings.ts';
import { headStart, withApp, type App, type Phone } from './phone.ts';
import type { Slowness } from './relay.ts';

const KILLS = setting('SYNC_KILLS', 100);
/** A kill falls at most so long after Sync now (S09). */
const WINDOW_MS = setting('SYNC_KILL_WINDOW_MS', 3_000);
/**
 * To the server, and twice as long back: so a batch fills most of the window, on an old Android as
 * well, which goes to and fro once more before it asks.
 */
const SLOW_MS = setting('SYNC_SLOW_MS', 200);

/** So many wait at least before a kill, so that the sending does not end by itself before it. */
const FEWEST_WAITING = TWENTY * 2;
const STOCK = TWENTY * 5;

/** Where a kill fell, told by what it left. */
type Fell = Fate | 'unsent' | 'over';

/** What a flow wants of its kills. */
interface Aimed {
  /** In words: `while the app was sending`. */
  readonly where: string;
  /** While the app sends. */
  readonly road: Slowness;
  /** How long the next one waits. `part` is by chance, from 0 to 1. */
  readonly wait: (part: number) => number;
  /** Whether this one fell where the flow wants it. The others are not counted. */
  readonly isHit: (fell: Fell, before: Both, after: Both) => boolean;
  /** So many times as many kills as are wanted there may be, with those that are not counted. */
  readonly most: number;
}

/** Lets the app send over this road, and ends it after the wait. Tells whether it asked at all. */
type SendAndKill = (road: Slowness, wait: number) => Promise<boolean>;

/** Android: Sync now is tapped, and from there the wait counts. */
function byTap(run: Run, app: App): SendAndKill {
  const { relay, appId } = run;
  const later = headStart(appId);
  let spot: Spot | null = null;
  return async (road, wait) => {
    spot = await ready(run, app, spot);
    const passed = await relay.passed();
    await relay.open(road);
    tapAndKill(appId, spot, Math.round(wait + later));
    await relay.shut();
    const hasAsked = (await relay.passed()) > passed;
    // Where the tap led to nothing, the button may stand elsewhere.
    if (!hasAsked) spot = null;
    return hasAsked;
  };
}

/** The simulator: nothing can tap there in time. The wait counts from the first bytes of the app. */
function bySignal({ relay }: Run, app: App, numberOf: () => number): SendAndKill {
  return async (road, wait) => {
    const passed = await relay.passed();
    const number = numberOf();
    await relay.open(road);
    app.beginToSend();
    await until('the app has asked the server', async () => (await relay.passed()) > passed);
    await pause(wait);
    process.kill(number, 'SIGKILL');
    await relay.shut();
    return true;
  };
}

/** For how long after that the first request is on its way, and about when its answer is there. */
function timesOf({ process: numberOf }: Phone, { up, down }: Slowness) {
  if (numberOf === null) return { window: WINDOW_MS, answer: WINDOW_MS / 2 };
  // For the encryption the first bytes go to and fro once, and the request does after that.
  const both = (up + down) * 2;
  return { window: both, answer: both };
}

/** From 0 to 1. It hangs on the seed and on the number of the kill alone. */
const chance = (seed: number, kill: number) =>
  createHash('sha256').update(`${seed}:${kill}`).digest().readUInt32BE(0) / 2 ** 32;

/** Until a hundred fell where they should. Every one of them is looked at, wherever it fell. */
async function kill(run: Run, app: App, { where, road, wait, isHit, most }: Aimed) {
  const { relay, phone } = run;
  const seed = setting('KILL_SEED', randomInt(1_000_000));
  const sendAndKill = phone.process === null ? byTap(run, app) : bySignal(run, app, phone.process);
  const fell: Record<Fell, number> = { unchanged: 0, unanswered: 0, partly: 0, unsent: 0, over: 0 };
  let hits = 0;
  let both = await look(run, app);
  for (let number = 0; hits < KILLS; number += 1) {
    if (number === KILLS * most) throw new Error(`only ${hits} of ${number} kills fell ${where}`);
    try {
      await relay.shut();
      if (both.phone.saved < FEWEST_WAITING) both = await enterUntil(STOCK, run, app);
      const hasAsked = await sendAndKill(road, wait(chance(seed, number)));
      const after = await look(run, app);
      const how = hasAsked ? (fateOf(both, after) ?? 'over') : 'unsent';
      fell[how] += 1;
      if (isHit(how, both, after)) hits += 1;
      both = after;
    } catch (error) {
      throw new Error(`kill ${number + 1} of seed ${seed}: ${messageOf(error)}`);
    }
  }
  const others = Object.values(fell).reduce((sum, count) => sum + count) - hits;
  return { seed, fell, others };
}

const inTheEnd = (entered: number, others: number) =>
  [
    `${others} other kills are not counted.`,
    `${entered} households: 0 lost, 0 doubled, and all sent at the end`,
  ].join(' ');

export const killDuringUpload: Check = (run) =>
  withApp(run, async (app) => {
    const { seed, fell, others } = await kill(run, app, {
      where: 'while the app was sending',
      road: { up: SLOW_MS, down: SLOW_MS * 2 },
      wait: (part) => part * WINDOW_MS,
      isHit: (how) => how !== 'unsent' && how !== 'over',
      most: 2,
    });
    if (fell.unanswered === 0) {
      throw new Error(`seed ${seed}: no kill fell between the storing and the first receipt`);
    }
    await sendTheRest(run, app);
    return [
      `${KILLS} kills while the app was sending, within ${WINDOW_MS / 1000} s of Sync now`,
      `(seed ${seed}): ${fell.unchanged} before the server had stored anything new,`,
      `${fell.unanswered} after that and before the phone had a receipt, ${fell.partly} with some`,
      `of the receipts kept; ${inTheEnd(run.entered, others)}`,
    ].join(' ');
  });

/** The answer comes so late that most of the window is the time of one request. */
export const killDuringRequest: Check = (run) =>
  withApp(run, async (app) => {
    const road = { up: SLOW_MS, down: SLOW_MS * 3 };
    const { window } = timesOf(run.phone, road);
    const { seed, fell, others } = await kill(run, app, {
      where: 'while a request was on its way',
      road,
      wait: (part) => part * window,
      isHit: (how) => how === 'unchanged' || how === 'unanswered',
      most: 3,
    });
    for (const [part, count] of [
      ['before the server had stored', fell.unchanged],
      ['after the server had stored', fell.unanswered],
    ] as const) {
      if (count === 0) throw new Error(`seed ${seed}: no kill fell ${part} the households`);
    }
    await sendTheRest(run, app);
    return [
      `${KILLS} kills while a request was on its way (seed ${seed}): ${fell.unchanged} before the`,
      `server had stored its households and ${fell.unanswered} after it, when the phone did not`,
      `know of that; ${inTheEnd(run.entered, others)}`,
    ].join(' ');
  });

/** The kills are spread over so long, which is about what twenty receipts take on an emulator. */
const SPREAD_MS = setting('SYNC_KILL_SPREAD_MS', 600);
/** So much later the next one falls where no receipt was there yet, or sooner where all were. */
const STEP_MS = setting('SYNC_KILL_STEP_MS', 100);

/**
 * Twenty receipts are written within a second, and when that begins hangs on the machine. So the
 * kills look for the middle of it: each comes sooner after one that was late, and later after one
 * that was early.
 */
export const killDuringReceiptWrite: Check = (run) =>
  withApp(run, async (app) => {
    const road = { up: SLOW_MS, down: SLOW_MS };
    let aim = timesOf(run.phone, road).answer;
    const kept = new Set<number>();
    const { seed, others } = await kill(run, app, {
      where: 'while the receipts of a request were written',
      road,
      wait: (part) => Math.max(0, aim + (part - 0.5) * SPREAD_MS),
      isHit(how, before, after) {
        const written = after.phone.received - before.phone.received;
        // From -1, where no receipt was there yet, to 1, where all twenty were.
        const late = Math.min(1, (written / TWENTY) * 2 - 1);
        aim = Math.max(0, aim - late * STEP_MS);
        const ofTheLast = keptOfTheLast(before, after);
        if (how !== 'partly' || ofTheLast === 0) return false;
        kept.add(ofTheLast);
        return true;
      },
      most: 3,
    });
    await sendTheRest(run, app);
    const [fewest, most] = [Math.min(...kept), Math.max(...kept)];
    return [
      `${KILLS} kills while the receipts of a request were written (seed ${seed}), with ${fewest} to`,
      `${most} of its ${TWENTY} kept, ${kept.size} different numbers of them;`,
      inTheEnd(run.entered, others),
    ].join(' ');
  });
