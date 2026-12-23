/**
 * The flows of the form (S07) on a running Android emulator where a member is signed in:
 *
 *   node e2e/form/run.ts <application id> <folder> [flow ...]
 *
 * They run in aeroplane mode. Maestro goes through the real screens with twenty households. What
 * has to fall within milliseconds goes over adb, on a form that a page of the test builds has
 * filled in; what the store then holds is read from the self-check screen. The folder keeps what
 * Maestro ran and wrote, and the last screen of a flow that failed.
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { adb, losses, shell } from '../adb.ts';

import { asOneRun, flow, throughTheForm, type Flow, type Household } from './household.ts';
import { around, fateOf, FIRST_AIM, steer, type Fate, type Held } from './kills.ts';
import { closeApp, restartPhone, spotOf, tap, tapAndKill, tapTwice, withApp } from './phone.ts';
import type { Spot, Timing } from './said.ts';

const MAESTRO = path.join(import.meta.dirname, '../../../../tools/phone/maestro');
const DOUBLE_TAPS = Number(process.env['FORM_DOUBLE_TAPS'] ?? 20);
const KILLS = Number(process.env['FORM_KILLS'] ?? 100);
/** Two taps so close together are a double tap (S07). Slower pairs are not counted. */
const DOUBLE_TAP_MS = 100;
/** So long after the first tap comes the second, in turn: before and while the record is written. */
const GAPS_MS = [0, 20, 40];

const read = (file: string) =>
  JSON.parse(readFileSync(path.join(import.meta.dirname, '../../../..', file), 'utf8')) as unknown;
const HOUSEHOLDS = read('tools/synthetic/phase1-households-20.json') as Household[];
const PLACES = read('apps/mobile/src/services/places/fixed-places.json') as {
  readonly id: string;
  readonly en: string;
  readonly kn: string;
}[];
/** The app may speak either language. */
const nameOf = (id: string) => {
  const place = PLACES.find((one) => one.id === id);
  return `${place?.en}|${place?.kn}`;
};

interface Run {
  readonly appId: string;
  /** These flows of this folder one after another. Throws when one fails. */
  readonly maestro: (flows: readonly Flow[]) => void;
}
/** What it found, in a few words. Throws when something is wrong. */
type Check = (run: Run) => Promise<string>;

function mustHold(count: number, { records, verified, drafts }: Held) {
  if (records === count && verified === count && drafts === 'none') return;
  throw new Error(`${records} held, ${verified} verified, drafts: ${drafts}; not ${count}`);
}

/** The times of S07's marks, for the trend. The reference phone decides (S09). */
function timingTable(timings: readonly Timing[]): string {
  const rows = timings.map(({ mark, taken, median }) => `| ${mark} | ${taken} | ${median} |`);
  return ['| Mark | Times taken | Median, ms |', '| --- | --- | --- |', ...rows].join('\n');
}

/** With a log of its own: what Maestro made the app write before is no answer to this. */
const heldNow = (appId: string) => withApp(appId, (app) => app.held());

const coreForm: Check = async ({ appId, maestro }) => {
  const total = HOUSEHOLDS.length;
  mustHold(0, await heldNow(appId));
  const places = HOUSEHOLDS.map(({ place }) => place);
  maestro([
    flow('offline'),
    ...HOUSEHOLDS.flatMap((one, at) => throughTheForm(one, places[at - 1], at + 1, nameOf)),
    flow('../parts/measured'),
  ]);
  const { timings, ...after } = await heldNow(appId);
  mustHold(total, after);
  for (const { mark, taken } of timings) {
    if (taken < total) throw new Error(`${mark} was timed ${taken} times, not ${total}`);
  }
  closeApp(appId);
  await restartPhone();
  maestro([flow('holds', { COUNT: `${total}` })]);
  const changed = places.filter((place, at) => {
    const before = places[at - 1];
    return before !== undefined && before.village_id !== place.village_id;
  }).length;
  return [
    `${total} of ${total} saved without a network and counted by Home,`,
    `the last place kept ${total - 1} times and then changed ${changed} times (place-kept);`,
    `the self-check screen shows the four times and every receipt of the reference as it should be;`,
    `${total} held and ${total} verified after a restart of the phone\n\n${timingTable(timings)}\n`,
  ].join(' ');
};

const decline: Check = async ({ appId, maestro }) => {
  const { records } = await heldNow(appId);
  maestro([flow('decline', { COUNT: `${records}` })]);
  mustHold(records, await heldNow(appId));
  return `nothing stored, ${records} held before and after`;
};

const doubleTap: Check = ({ appId }) =>
  withApp(appId, async (app) => {
    let { records } = await app.held();
    let save: Spot | null = null;
    let [quick, slow, slowest, quickest] = [0, 0, 0, Infinity];
    while (quick < DOUBLE_TAPS) {
      if (quick + slow === DOUBLE_TAPS * 3) {
        const tooFew = `only ${quick} of ${quick + slow} pairs came within ${DOUBLE_TAP_MS} ms`;
        throw new Error(`${tooFew} (the quickest ${quickest} ms)`);
      }
      closeApp(appId);
      await app.fill(records, 'filled');
      save ??= spotOf('save');
      const took = tapTwice(save, GAPS_MS[(quick + slow) % GAPS_MS.length] ?? 0);
      quickest = Math.min(quickest, took);
      if (took <= DOUBLE_TAP_MS) {
        spotOf('reference');
        quick += 1;
        slowest = Math.max(slowest, took);
      } else slow += 1;
      records += 1;
      mustHold(records, await app.held());
    }
    return [
      `${quick} pairs of taps within ${DOUBLE_TAP_MS} ms (the slowest ${slowest.toFixed(0)} ms),`,
      `each with one record and its reference in sight; ${slow} slower pairs, one record each`,
    ].join(' ');
  });

const killDuringSave: Check = ({ appId }) =>
  withApp(appId, async (app) => {
    let { records } = await app.held();
    let save: Spot | null = null;
    let aim = FIRST_AIM;
    let fate: Fate = 'saved';
    const fell = { kept: 0, saved: 0 };
    const waits: number[] = [];
    for (let kill = 0; kill < KILLS; kill += 1) {
      await app.fill(records, fate === 'saved' ? 'filled' : 'kept');
      save ??= spotOf('save');
      const wait = around(aim, Math.random());
      tapAndKill(appId, save, wait);
      fate = fateOf(records, await app.held());
      fell[fate] += 1;
      waits.push(wait);
      if (fate === 'saved') records += 1;
      aim = steer(aim, fate);
    }
    if (fate === 'kept') {
      // The last family is saved in peace, with every answer that it had given.
      await app.fill(records, 'kept');
      tap(save ?? spotOf('save'));
      spotOf('reference');
      records += 1;
    }
    mustHold(records, await app.held());
    if (fell.kept === 0) throw new Error('no kill fell before the record was written');
    if (fell.saved === 0) throw new Error('no kill fell after the record was written');
    return [
      `${KILLS} kills from ${Math.min(...waits)} to ${Math.max(...waits)} ms after the tap:`,
      `${fell.kept} before the record was written, every answer kept, and ${fell.saved} after it;`,
      `no half record`,
    ].join(' ');
  });

const CHECKS: Readonly<Record<string, Check>> = {
  'core-form-offline-20': coreForm,
  decline,
  'double-tap-save': doubleTap,
  'kill-during-save': killDuringSave,
};

function report(line: string) {
  console.log(line);
  const summary = process.env['GITHUB_STEP_SUMMARY'] ?? '';
  if (summary !== '') appendFileSync(summary, `${line}\n`);
}

async function main(): Promise<number> {
  const [appId = '', folder = '', ...named] = process.argv.slice(2);
  const names = named.length === 0 ? Object.keys(CHECKS) : named;
  if (appId === '' || folder === '' || !names.every((name) => Object.hasOwn(CHECKS, name))) {
    console.error(`usage: run.ts <application id> <folder> [${Object.keys(CHECKS).join('|')} ...]`);
    return 2;
  }
  mkdirSync(folder, { recursive: true });
  let right = true;
  shell('cmd connectivity airplane-mode enable');
  try {
    // Also after one that failed, so that one run shows everything that is wrong.
    for (const name of names) {
      let runs = 0;
      const maestro = (flows: readonly Flow[]) => {
        const file = path.join(folder, `${name}-${(runs += 1)}.yaml`);
        writeFileSync(file, asOneRun(appId, import.meta.dirname, flows));
        const given = [path.join(folder, 'maestro'), '--env', `APP_ID=${appId}`, file];
        execFileSync(MAESTRO, given, { stdio: 'inherit' });
      };
      try {
        report(`- ${name}: ${await CHECKS[name]?.({ appId, maestro })}`);
      } catch (error) {
        right = false;
        report(`- ${name}: FAILED: ${error instanceof Error ? error.message : String(error)}`);
        writeFileSync(path.join(folder, `${name}.png`), adb(['exec-out', 'screencap', '-p']));
      }
    }
  } finally {
    shell('cmd connectivity airplane-mode disable');
  }
  console.log(losses());
  return right ? 0 : 1;
}

process.exitCode = await main();
