/**
 * The flows of the sending (S09, S16 and S17, tier 2), and what Home counts of it (S18), on a
 * running phone against the server of the job:
 *
 *   node e2e/sync/run.ts <application id> <server folder> <folder> [--iphone <name>] [flow ...]
 *
 * Between the phone and the server stands a road of the driver's own (relay.ts), where the network
 * goes away and comes back. Every flow ends with both sides: the self-check screen says what the
 * phone holds, and the server whether each household stands there once, with a receipt that it
 * signed. A test build on which nobody has signed in is enough to begin with.
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

import { losses } from '../adb.ts';
import { asOneRun, flow } from '../form/household.ts';
import { tap } from '../form/phone.ts';

import {
  askedTheServer,
  enterTwenty,
  heldNow,
  look,
  loseNetwork,
  messageOf,
  ready,
  sendTheRest,
  SENT_MS,
  setting,
  signIn,
  TWENTY,
  until,
  type Check,
  type Run,
} from './check.ts';
import { clockJump } from './clock.ts';
import { changeTheNewest, counts, save } from './home-count.ts';
import { iPhone } from './iphone.ts';
import { killDuringReceiptWrite, killDuringRequest, killDuringUpload } from './kills.ts';
import { android, withApp } from './phone.ts';
import { startRelayThread } from './relay-thread.ts';
import { AT_ONCE } from './relay.ts';
import { secureAndTrim } from './secured.ts';
import { askServer } from './server.ts';
import { sharedPhone } from './shared-phone.ts';
import {
  migrationFailure,
  migrationWith200,
  newerSchema,
  storageFullOnReceipt,
} from './storage.ts';

/** The port that the app knows, or that `adb reverse` leads to. The server stands on the other. */
const RELAY_PORT = setting('SYNC_RELAY_PORT', 8443);
const SERVER_PORT = setting('JOB_SERVER_PORT', 8444);
const MAESTRO = path.join(import.meta.dirname, '../../../../tools/phone/maestro');
/** For so long the answer is on its way when the network is taken away. */
const ANSWER_HELD_MS = setting('SYNC_ANSWER_HELD_MS', 5_000);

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
  const sent = async () => (await heldNow(run)).stored;
  if ((await sent()) !== 0) throw new Error('something was sent without a network');
  const passed = await run.relay.passed();
  await run.relay.open(AT_ONCE);
  run.phone.network(true);
  run.maestro([flow('sync-now')]);
  await askedTheServer(run, passed);
  await until('all twenty are on the server', async () => (await sent()) >= TWENTY);
  await run.relay.quiet(SENT_MS);
  run.maestro([holds(0, TWENTY)]);
  const { stored, held, problems } = await heldNow(run);
  if (stored !== TWENTY || held > 0 || problems.length > 0) {
    throw new Error(`the server: ${stored} stored, ${held} held; ${problems.join('; ')}`);
  }
  return [
    `${TWENTY} of ${TWENTY} households saved without a network, there after the app was ended and`,
    `the phone restarted, sent with Sync now, and received on the phone;`,
    `the server holds each once, with a receipt that it signed`,
  ].join(' ');
};

const networkLost: Check = (run) =>
  withApp(run, async (app) => {
    await run.relay.shut();
    const waiting = await enterTwenty(run, app);
    const spot = await ready(run, app);
    await run.relay.open({ up: 0, down: ANSWER_HELD_MS });
    tap(spot);
    await until('the server has stored them', async () => {
      return (await heldNow(run)).stored === run.entered;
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

/** What a member saves by hand to see Home count it. */
const THREE = 3;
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
  await until('all three are on the server', async () => (await heldNow(run)).stored >= THREE);
  await run.relay.quiet(SENT_MS);
  run.maestro([counts(0, THREE)]);
  const { stored, held, problems } = await heldNow(run);
  if (stored !== THREE || held > 0 || problems.length > 0) {
    throw new Error(`the server: ${stored} stored, ${held} held; ${problems.join('; ')}`);
  }
  return [
    `what Home counts is what the database holds after ${THREE} saves without a network, a restart,`,
    `a change and a sync: 4 of 4; the server holds each of the ${THREE} once`,
  ].join(' ');
};

/** What runs where nothing is named. */
const USUAL: Readonly<Record<string, Check>> = {
  'phase1-end-to-end': endToEnd,
  'kill-during-upload': killDuringUpload,
  'network-lost-during-upload': networkLost,
  'home-count': homeCount,
};
const CHECKS: Readonly<Record<string, Check>> = {
  ...USUAL,
  // Those of S16 and S17 have a job of their own.
  'kill-during-request': killDuringRequest,
  'kill-during-receipt-write': killDuringReceiptWrite,
  'clock-jump': clockJump,
  'storage-full-on-receipt': storageFullOnReceipt,
  'newer-schema': newerSchema,
  'migration-failure': migrationFailure,
  'migration-with-200': migrationWith200,
  'secure-and-trim': secureAndTrim,
  'shared-phone': sharedPhone,
};
/** The others need what only adb can do. */
const ON_IPHONE = ['phase1-end-to-end', 'kill-during-request', 'kill-during-receipt-write'];
/** They begin as on a new phone, whatever went before. */
const ON_A_NEW_PHONE = ['phase1-end-to-end', 'home-count', 'migration-with-200', 'shared-phone'];
/**
 * What it leaves is no beginning for another one: a phone that has heard of a time to come, and a
 * server that holds households for a leader.
 */
const LEAVES_SOMETHING = ['secure-and-trim', 'shared-phone'];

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
  const usual = Object.keys(USUAL).filter((name) => known.includes(name));
  const names = named.length === 0 ? usual : named;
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
  const before = { stored: 0, held: 0 };
  const run: Run = { appId, phone, relay, server, maestro, member: 0, entered: 0, before };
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
        isInOrder = !LEAVES_SOMETHING.includes(name);
      } catch (error) {
        right = false;
        report(`- ${name}: FAILED: ${messageOf(error)} (${took()})`);
        // Whatever it was, the next one begins with a phone that answers (`signIn`).
        try {
          phone.picture(path.join(folder, `${name}.png`));
          phone.explain(appId, serverFolder);
        } catch (error) {
          console.log(`the phone could not be asked: ${messageOf(error)}`);
        }
      }
    }
  } finally {
    phone.comeBack();
    phone.network(true);
    server.stop();
    await relay.stop();
  }
  console.log(losses());
  return right ? 0 : 1;
}

process.exitCode = await main();
