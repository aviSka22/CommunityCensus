/**
 * The flows of the sending (S09, tier 2), and what Home counts of it (S18), on a running phone
 * against the server of the job:
 *
 *   node e2e/sync/run.ts <application id> <server folder> <folder> [--iphone <name>] [flow ...]
 *
 * Between the phone and the server stands a road of the driver's own (relay.ts), where the network
 * goes away and comes back. Every flow ends with both sides: the self-check screen says what the
 * phone holds, and the server whether each household stands there once, with a receipt that it
 * signed. A test build on which nobody has signed in is enough to begin with.
 */
import { execFileSync } from 'node:child_process';
import { createHash, randomInt } from 'node:crypto';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { parseArgs } from 'node:util';

import { losses } from '../adb.ts';
import { asOneRun, flow, type Flow } from '../form/household.ts';
import { tap, tapAndKill } from '../form/phone.ts';
import type { Spot } from '../form/said.ts';

import { fateOf, mustAccountFor, mustAllBeSent, type Both, type Fate } from './holdings.ts';
import { changeTheNewest, counts, save } from './home-count.ts';
import { android, headStart, iPhone, syncNow, withApp, type App, type Phone } from './phone.ts';
import { startRelayThread } from './relay-thread.ts';
import { AT_ONCE, type Relay } from './relay.ts';
import { askServer, type Server } from './server.ts';

const setting = (name: string, usual: number) => Number(process.env[name] ?? usual);
/** The port that the app knows, or that `adb reverse` leads to. The server stands on the other. */
const RELAY_PORT = setting('SYNC_RELAY_PORT', 8443);
const SERVER_PORT = setting('JOB_SERVER_PORT', 8444);
const MAESTRO = path.join(import.meta.dirname, '../../../../tools/phone/maestro');

const KILLS = setting('SYNC_KILLS', 100);
/** A kill falls at most so long after Sync now (S09). */
const WINDOW_MS = setting('SYNC_KILL_WINDOW_MS', 3_000);
/**
 * To the server, and twice as long back: so a batch fills most of the window, on an old Android as
 * well, which goes to and fro once more before it asks.
 */
const SLOW_MS = setting('SYNC_SLOW_MS', 200);
/** For so long the answer is on its way when the network is taken away. */
const ANSWER_HELD_MS = setting('SYNC_ANSWER_HELD_MS', 5_000);
/** In this time a run begins that a link, a start or a save has asked for. */
const QUIET_MS = setting('SYNC_QUIET_MS', 700);
/** Longer than the phone takes to check a batch of receipts, before it sends the next. */
const SENT_MS = setting('SYNC_SENT_MS', 4_000);
const PATIENCE_MS = setting('SYNC_PATIENCE_MS', 60_000);

/** What the self-check screen enters at a time, and what one request holds. */
const TWENTY = 20;
/** What a member saves by hand to see Home count it. */
const THREE = 3;
/** So many wait at least before a kill, so that the sending does not end by itself before it. */
const FEWEST_WAITING = TWENTY * 2;
const STOCK = TWENTY * 5;

interface Run {
  readonly appId: string;
  readonly phone: Phone;
  readonly relay: Relay;
  readonly server: Server;
  /** These flows one after another, as one run. Throws when one fails. */
  readonly maestro: (flows: readonly Flow[], env?: Readonly<Record<string, string>>) => void;
  /** Each fresh install has a member of its own. */
  members: number;
  /** Households that were entered since the last fresh install. */
  entered: number;
  /** What the server held at that time. */
  before: number;
}
/** What it found, in a few words. Throws when something is wrong. */
type Check = (run: Run) => Promise<string>;

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

async function until(what: string, isSo: () => boolean | Promise<boolean>): Promise<void> {
  const last = Date.now() + PATIENCE_MS;
  while (!(await isSo())) {
    if (Date.now() > last) throw new Error(`not within ${PATIENCE_MS / 1000} s: ${what}`);
    await pause(50);
  }
}

/** The app as on a new phone, and a member who signs in with the code of the stand-in. */
async function signIn(run: Run): Promise<void> {
  run.phone.network(true);
  await run.relay.open(AT_ONCE);
  run.members += 1;
  const { mobile, code } = run.server;
  run.maestro([flow('fresh'), flow('../parts/ask-for-code')], { MOBILE: mobile(run.members) });
  run.maestro([flow('../parts/enter-code')], { CODE: code(run.members) });
  run.entered = 0;
  run.before = (await run.server.holds()).stored;
}

async function loseNetwork({ relay, phone }: Run): Promise<void> {
  await relay.cut();
  phone.network(false);
}

/** Tells a phone that asks nothing from one whose requests come to nothing. */
const askedTheServer = ({ relay }: Run, passed: number) =>
  until('Sync now has asked the server', async () => (await relay.passed()) > passed);

const holds = (waiting: number, received: number) =>
  flow('holds', {
    ALL: `${waiting + received}`,
    WAITING: `${waiting}`,
    RECEIVED: `${received}`,
  });

const endToEnd: Check = async (run) => {
  await loseNetwork(run);
  run.maestro([flow('households')]);
  run.entered = TWENTY;
  run.phone.end(run.appId);
  await run.phone.restart();
  run.maestro([holds(TWENTY, 0)]);
  const sent = async () => (await run.server.holds()).stored - run.before;
  if ((await sent()) !== 0) throw new Error('something was sent without a network');
  const passed = await run.relay.passed();
  await run.relay.open(AT_ONCE);
  run.phone.network(true);
  run.maestro([flow('sync-now')]);
  await askedTheServer(run, passed);
  await until('all twenty are on the server', async () => (await sent()) >= TWENTY);
  await run.relay.quiet(SENT_MS);
  run.maestro([holds(0, TWENTY)]);
  const { held, problems } = await run.server.holds();
  if ((await sent()) !== TWENTY || held > 0 || problems.length > 0) {
    throw new Error(`the server: ${await sent()} stored, ${held} held; ${problems.join('; ')}`);
  }
  return [
    `${TWENTY} of ${TWENTY} households saved without a network, there after the app was ended and`,
    `the phone restarted, sent with Sync now, and received on the phone;`,
    `the server holds each once, with a receipt that it signed`,
  ].join(' ');
};

/** What both sides hold now, with every household accounted for. */
async function look(run: Run, app: App): Promise<Both> {
  const phone = await app.holdings();
  const both = { phone, server: await run.server.holds() };
  mustAccountFor(run.entered, run.before, both);
  return both;
}

async function enterUntil(waiting: number, run: Run, app: App): Promise<Both> {
  let both: Both;
  do {
    await app.enter();
    run.entered += TWENTY;
    both = await look(run, app);
  } while (both.phone.saved < waiting);
  return both;
}

/** With the road shut: Sync details stands there, and the app begins to send nothing by itself. */
async function ready({ relay }: Run, app: App, known: Spot | null): Promise<Spot> {
  app.syncDetails();
  const spot = known ?? syncNow();
  await relay.quiet(QUIET_MS);
  return spot;
}

/** Sync now, in peace. Whatever it leaves behind is a fault. */
async function sendTheRest(run: Run, app: App): Promise<Both> {
  const { relay } = run;
  await relay.shut();
  const spot = await ready(run, app, null);
  const passed = await relay.passed();
  await relay.open(AT_ONCE);
  tap(spot);
  await askedTheServer(run, passed);
  // A slow phone rests between two batches. What it has left behind in the end is told below.
  const last = Date.now() + PATIENCE_MS;
  const stored = async () => (await run.server.holds()).stored - run.before;
  while ((await stored()) < run.entered && Date.now() < last) await pause(50);
  await relay.quiet(SENT_MS);
  await relay.shut();
  const both = await look(run, app);
  mustAllBeSent(run.entered, run.before, both);
  return both;
}

/** From 0 to 1. It hangs on the seed and on the number of the kill alone. */
const chance = (seed: number, kill: number) =>
  createHash('sha256').update(`${seed}:${kill}`).digest().readUInt32BE(0) / 2 ** 32;

const killDuringUpload: Check = (run) =>
  withApp(run.appId, async (app) => {
    const { relay, appId } = run;
    const seed = setting('KILL_SEED', randomInt(1_000_000));
    const later = headStart(appId);
    const fell: Record<Fate | 'unsent' | 'over', number> = {
      unchanged: 0,
      unanswered: 0,
      partly: 0,
      unsent: 0,
      over: 0,
    };
    const counted = () => fell.unchanged + fell.unanswered + fell.partly;
    let spot: Spot | null = null;
    let both = await look(run, app);
    for (let kill = 0; counted() < KILLS; kill += 1) {
      if (kill === KILLS * 2) {
        throw new Error(`only ${counted()} of ${kill} kills fell while the app was sending`);
      }
      try {
        await relay.shut();
        if (both.phone.saved < FEWEST_WAITING) both = await enterUntil(STOCK, run, app);
        spot = await ready(run, app, spot);
        const passed = await relay.passed();
        await relay.open({ up: SLOW_MS, down: SLOW_MS * 2 });
        tapAndKill(appId, spot, Math.round(chance(seed, kill) * WINDOW_MS + later));
        await relay.shut();
        const after = await look(run, app);
        const isSending = (await relay.passed()) > passed;
        fell[isSending ? (fateOf(both, after) ?? 'over') : 'unsent'] += 1;
        // Where the tap led to nothing, the button may stand elsewhere.
        if (!isSending) spot = null;
        both = after;
      } catch (error) {
        throw new Error(`kill ${kill + 1} of seed ${seed}: ${messageOf(error)}`);
      }
    }
    if (fell.unanswered === 0) {
      throw new Error(`seed ${seed}: no kill fell between the storing and the first receipt`);
    }
    await sendTheRest(run, app);
    return [
      `${counted()} kills while the app was sending, within ${WINDOW_MS / 1000} s of Sync now`,
      `(seed ${seed}): ${fell.unchanged} before the server had stored anything new,`,
      `${fell.unanswered} after that and before the phone had a receipt, ${fell.partly} with some`,
      `of the receipts kept; ${fell.unsent + fell.over} other kills, before or after the sending,`,
      `are not counted. ${run.entered} households: 0 lost, 0 doubled, and all sent at the end`,
    ].join(' ');
  });

const networkLost: Check = (run) =>
  withApp(run.appId, async (app) => {
    await run.relay.shut();
    const waiting = await enterUntil(TWENTY, run, app);
    const spot = await ready(run, app, null);
    await run.relay.open({ up: 0, down: ANSWER_HELD_MS });
    tap(spot);
    await until('the server has stored them', async () => {
      return (await run.server.holds()).stored - run.before === run.entered;
    });
    await loseNetwork(run);
    const { saved, received } = (await look(run, app)).phone;
    if (saved !== waiting.phone.saved) {
      throw new Error(`${waiting.phone.saved - saved} counted as sent without an answer`);
    }
    run.phone.network(true);
    await sendTheRest(run, app);
    return [
      `${saved} households stored by the server while the network went away with its answer:`,
      `they still waited on the phone beside ${received} received, and after the next Sync now`,
      `the server holds each of ${run.entered} once and the phone has every receipt`,
    ].join(' ');
  });

/** Home says the same as the database of the phone at four points: 4 of 4 (S18). */
const homeCount: Check = async (run) => {
  await loseNetwork(run);
  run.maestro([...save(THREE), counts(THREE, 0)]);
  run.entered = THREE;
  run.phone.end(run.appId);
  run.maestro([holds(THREE, 0), counts(THREE, 0)]);
  run.maestro([...changeTheNewest, counts(THREE, 0)]);
  await run.relay.open(AT_ONCE);
  run.phone.network(true);
  run.maestro([flow('sync-now')]);
  const sent = async () => (await run.server.holds()).stored - run.before;
  await until('all three are on the server', async () => (await sent()) >= THREE);
  await run.relay.quiet(SENT_MS);
  run.maestro([counts(0, THREE)]);
  const { held, problems } = await run.server.holds();
  if ((await sent()) !== THREE || held > 0 || problems.length > 0) {
    throw new Error(`the server: ${await sent()} stored, ${held} held; ${problems.join('; ')}`);
  }
  return [
    `what Home counts is what the database holds after ${THREE} saves without a network, a restart,`,
    `a change and a sync: 4 of 4; the server holds each of the ${THREE} once`,
  ].join(' ');
};

const CHECKS: Readonly<Record<string, Check>> = {
  'phase1-end-to-end': endToEnd,
  'kill-during-upload': killDuringUpload,
  'network-lost-during-upload': networkLost,
  'home-count': homeCount,
};
/** They count from nothing. */
const ON_A_NEW_PHONE = ['phase1-end-to-end', 'home-count'];
/** The others go over adb. */
const ON_IPHONE = ['phase1-end-to-end'];

function report(line: string) {
  console.log(line);
  const summary = process.env['GITHUB_STEP_SUMMARY'] ?? '';
  if (summary !== '') appendFileSync(summary, `${line}\n`);
}

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    options: { iphone: { type: 'string' } },
    allowPositionals: true,
  });
  const [appId = '', serverFolder = '', folder = '', ...named] = positionals;
  const known = values.iphone === undefined ? Object.keys(CHECKS) : ON_IPHONE;
  const names = named.length === 0 ? known : named;
  if (folder === '' || !names.every((name) => known.includes(name))) {
    const usage = '<application id> <server folder> <folder> [--iphone <name>]';
    console.error(`usage: run.ts ${usage} [${known.join('|')} ...]`);
    return 2;
  }
  mkdirSync(folder, { recursive: true });
  const relay = await startRelayThread(RELAY_PORT, SERVER_PORT);
  const server = askServer(serverFolder);
  const phone =
    values.iphone === undefined
      ? android(RELAY_PORT)
      : iPhone(values.iphone, path.join(serverFolder, 'authority.pem'));
  let runs = 0;
  const maestro: Run['maestro'] = (flows, env = {}) => {
    const file = path.join(folder, `${(runs += 1)}.yaml`);
    writeFileSync(file, asOneRun(appId, import.meta.dirname, flows));
    // By the command line, so that no code stands in a file that is kept.
    const given = Object.entries({ APP_ID: appId, ...env }).flatMap(([name, value]) => [
      '--env',
      `${name}=${value}`,
    ]);
    try {
      execFileSync(MAESTRO, [path.join(folder, 'maestro'), ...given, file], { stdio: 'inherit' });
    } catch {
      // Its own words would repeat the command, with the code.
      throw new Error(`${flows.map((one) => path.basename(one.file, '.yaml')).join(', ')} failed`);
    }
  };
  const run: Run = { appId, phone, relay, server, maestro, members: 0, entered: 0, before: 0 };
  let right = true;
  /** Somebody is signed in, and nothing went wrong since. */
  let isInOrder = false;
  try {
    // Also after one that failed, so that one run shows everything that is wrong.
    for (const name of names) {
      const began = Date.now();
      const took = () => `${Math.round((Date.now() - began) / 1000)} s`;
      try {
        if (!isInOrder || ON_A_NEW_PHONE.includes(name)) await signIn(run);
        isInOrder = false;
        report(`- ${name}: ${await CHECKS[name]?.(run)} (${took()})`);
        isInOrder = true;
      } catch (error) {
        right = false;
        report(`- ${name}: FAILED: ${messageOf(error)} (${took()})`);
        phone.picture(path.join(folder, `${name}.png`));
      }
    }
  } finally {
    phone.network(true);
    server.stop();
    await relay.stop();
  }
  console.log(losses());
  return right ? 0 : 1;
}

process.exitCode = await main();
