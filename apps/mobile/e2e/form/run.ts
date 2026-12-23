/**
 * The flows of the form (S07, S12, S14) on a running phone where a member is signed in:
 *
 *   node e2e/form/run.ts <application id> <folder> [flow ...]
 *   node e2e/form/run.ts <application id> <folder> --iphone <name> --held <number>
 *
 * On the Android emulator they run in aeroplane mode. Maestro goes through the real screens with
 * synthetic households. What has to fall within milliseconds goes over adb, on a form that a page
 * of the test builds has filled in; what the store then holds is read from the self-check screen.
 * The iPhone simulator takes one of them, and has to be told how many households it holds. The
 * folder keeps what Maestro ran and wrote, and the last screen of a flow that failed.
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

import { adb, airplaneMode, losses, shell } from '../adb.ts';
import { PROFILES } from '../screens/cells.ts';

import { checksOnScreen, enrol, PASSED_IN_SIXTEEN } from './enrol.ts';
import { familyIn, textsIn, twentyIn } from './given.ts';
import { asOneRun, flow, levelsOf, throughTheForm, type Flow, type Language } from './household.ts';
import { around, fateOf, FIRST_AIM, steer, type Fate, type Held } from './kills.ts';
import { closeApp, restartPhone, spotOf, tap, tapAndKill, tapTwice, withApp } from './phone.ts';
import { placeStep } from './place-step.ts';
import type { Spot, Timing } from './said.ts';

const ROOT = path.join(import.meta.dirname, '../../../..');
const MAESTRO = path.join(ROOT, 'tools/phone/maestro');
const XCRUN = process.env['XCRUN'] ?? 'xcrun';
const DOUBLE_TAPS = Number(process.env['FORM_DOUBLE_TAPS'] ?? 20);
const KILLS = Number(process.env['FORM_KILLS'] ?? 100);
/** Households in one run of Maestro, which is ended after half an hour: all twenty take as long. */
const IN_ONE_RUN = 10;
/** So often the self-check screen enters a family to measure the form. */
const MEASURED = 10;
/** Two taps so close together are a double tap (S07). Slower pairs are not counted. */
const DOUBLE_TAP_MS = 100;
/** So long after the first tap comes the second, in turn: before and while the record is written. */
const GAPS_MS = [0, 20, 40];

const HOUSEHOLDS = twentyIn(ROOT);
const FIVE = { kn: familyIn(ROOT, 'family-of-five'), en: familyIn(ROOT, 'family-of-five-en') };
const TEXTS = textsIn(ROOT);

/** The simulator of this name, and the households that its app holds before the first flow. */
interface IPhone {
  readonly name: string;
  readonly held: number;
}
interface Run {
  readonly appId: string;
  readonly iphone: IPhone | null;
  /** These flows of this folder one after another. Throws when one fails. */
  readonly maestro: (flows: readonly Flow[]) => void;
}
/** What it found, in a few words. Throws when something is wrong. */
type Check = (run: Run) => Promise<string>;

function mustHold(count: number, { records, verified, drafts }: Held) {
  if (records === count && verified === count && drafts === 'none') return;
  throw new Error(`${records} held, ${verified} verified, drafts: ${drafts}; not ${count}`);
}

function mustBeTimed(count: number, timings: readonly Timing[]) {
  for (const { mark, taken } of timings) {
    if (taken < count) throw new Error(`${mark} was timed ${taken} times, not ${count}`);
  }
}

/** The times of S07's marks, for the trend. The reference phone decides (FV-S12-01). */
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
  const entering = HOUSEHOLDS.map((one, at) => throughTheForm(one, places[at - 1], at + 1, TEXTS));
  maestro([flow('offline'), ...entering.slice(0, IN_ONE_RUN).flat()]);
  // The app goes on where it stands, so that it has the times of all twenty.
  maestro([...entering.slice(IN_ONE_RUN).flat(), flow('../parts/measured')]);
  const { timings, ...after } = await heldNow(appId);
  mustHold(total, after);
  mustBeTimed(total, timings);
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

/** `enrol-five`, once in each language. The iPhone tells what it holds to nobody but Maestro. */
const enrolFive =
  (...languages: readonly Language[]): Check =>
  async ({ appId, iphone, maestro }) => {
    const before = iphone?.held ?? (await heldNow(appId)).records;
    const isOffline = iphone === null;
    const COUNT = `${before + languages.length}`;
    maestro([
      ...languages.flatMap((language, at) =>
        enrol(FIVE[language], before + at + 1, { language, isOffline }, TEXTS),
      ),
      flow('holds', { COUNT }),
    ]);
    return [
      `a family of five entered in ${languages.join(' and in ')} without`,
      `${isOffline ? 'a network' : 'the server'}, the three kinds of preset seen and changed with`,
      `one tap each, the reference shown, and the place kept for the next household; ${COUNT} held`,
      `and verified`,
    ].join(' ');
  };

const SMALL = 'enrol-five-small';
/** The phone of 320 by 568 points, on the emulator that runs. */
const onTheSmallest: Check = (run) => {
  const { width, height, density } = PROFILES.small.display;
  shell(`wm size ${width}x${height}`);
  shell(`wm density ${density}`);
  return enrolFive('kn')(run);
};
function ownDisplay() {
  shell('wm size reset');
  shell('wm density reset');
}

const onScreen: Check = async ({ appId, maestro }) => {
  const [one] = HOUSEHOLDS;
  const count = (await heldNow(appId)).records + 2;
  const sixteen = familyIn(ROOT, 'family-of-sixteen');
  const nextYear = new Date().getFullYear() + 1;
  maestro(
    checksOnScreen({ one, sixteen, nextYear }, count, { language: 'kn', isOffline: true }, TEXTS),
  );
  mustHold(count, await heldNow(appId));
  const flags = await withApp(appId, (app) => app.flags());
  if (flags !== PASSED_IN_SIXTEEN.join(', ')) throw new Error(`the saved bytes say: ${flags}`);
  return [
    `an answer that is missing, a number of nine digits, an age of 121, a date in the future and a`,
    `family without a head each stopped the member, with the reason beside the question;`,
    `${PASSED_IN_SIXTEEN.length} soft checks passed with one tap, and the saved bytes name them`,
  ].join(' ');
};

const stepOfPlace: Check = async ({ appId, maestro }) => {
  const { records } = await heldNow(appId);
  const [first, second] = HOUSEHOLDS;
  const languages = ['kn', 'en'] as const;
  maestro(
    languages.flatMap((language, at) =>
      placeStep([first, second], records + 2 * (at + 1), { language, isOffline: true }, TEXTS),
    ),
  );
  mustHold(records + 2 * languages.length, await heldNow(appId));
  return [
    `in ${languages.join(' and in ')} the place of the last household stood in the next one;`,
    `without a taluk and without a village neither Next nor Save went on, and the reason stood`,
    `beside the empty row; a village that was found by its name brought its hobli`,
  ].join(' ');
};

const measure: Check = async ({ appId }) => {
  // Only what is taken from here on counts.
  closeApp(appId);
  return withApp(appId, async (app) => {
    const { records } = await app.held();
    const { entered, timings, ...after } = await app.measured();
    if (entered !== `${MEASURED} of ${MEASURED}`) throw new Error(`entered: ${entered}`);
    mustHold(records + MEASURED, after);
    mustBeTimed(MEASURED, timings);
    return [
      `the self-check screen entered a family of five ${MEASURED} times through the pages of the`,
      `form\n\n${timingTable(timings)}\n`,
    ].join(' ');
  });
};

const decline: Check = async ({ appId, maestro }) => {
  const { records } = await heldNow(appId);
  // Where nothing was saved yet the phone knows no village, and one is chosen.
  const [{ place }] = HOUSEHOLDS;
  maestro([flow('decline', { COUNT: `${records}`, ...levelsOf(place, TEXTS) })]);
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
  'enrol-five': enrolFive('kn', 'en'),
  'checks-on-screen': onScreen,
  'place-step': stepOfPlace,
  'measure-form': measure,
  decline,
  'double-tap-save': doubleTap,
  'kill-during-save': killDuringSave,
  [SMALL]: onTheSmallest,
};
/** The smallest phone is an old one, and runs in the job of the oldest Android. */
const USUAL = Object.keys(CHECKS).filter((name) => name !== SMALL);
/** The others go over adb. */
const ON_IPHONE = ['enrol-five'];

function report(line: string) {
  console.log(line);
  const summary = process.env['GITHUB_STEP_SUMMARY'] ?? '';
  if (summary !== '') appendFileSync(summary, `${line}\n`);
}

const USAGE = `usage: run.ts <application id> <folder> [${Object.keys(CHECKS).join('|')} ...]
       run.ts <application id> <folder> --iphone <name> --held <number>`;

/** What it was asked for, or null where that cannot be done. */
function asked() {
  const { values, positionals } = parseArgs({
    options: { iphone: { type: 'string' }, held: { type: 'string', default: '' } },
    allowPositionals: true,
  });
  const [appId = '', folder = '', ...named] = positionals;
  const { iphone: name, held } = values;
  const known = name === undefined ? Object.keys(CHECKS) : ON_IPHONE;
  const usual = name === undefined ? USUAL : ON_IPHONE;
  if (folder === '' || !named.every((one) => known.includes(one))) return null;
  if ((name !== undefined) !== /^\d+$/.test(held)) return null;
  const iphone = name === undefined ? null : { name, held: Number(held) };
  return { appId, folder, iphone, names: named.length === 0 ? usual : named };
}

async function main(): Promise<number> {
  const given = asked();
  if (given === null) {
    console.error(USAGE);
    return 2;
  }
  const { appId, folder, iphone, names } = given;
  const airplane = (isOn: boolean) => (iphone === null ? airplaneMode(isOn) : undefined);
  const picture = (file: string) =>
    iphone === null
      ? writeFileSync(file, adb(['exec-out', 'screencap', '-p']))
      : void execFileSync(XCRUN, ['simctl', 'io', iphone.name, 'screenshot', file]);
  mkdirSync(folder, { recursive: true });
  /** Goes before the first flow of all, in one start of Maestro with it. */
  let opening = [flow('first-form')];
  let right = true;
  airplane(true);
  try {
    // Also after one that failed, so that one run shows everything that is wrong.
    for (const name of names) {
      let runs = 0;
      const maestro = (flows: readonly Flow[]) => {
        const file = path.join(folder, `${name}-${(runs += 1)}.yaml`);
        writeFileSync(file, asOneRun(appId, import.meta.dirname, [...opening, ...flows]));
        opening = [];
        const words = [path.join(folder, 'maestro'), '--env', `APP_ID=${appId}`, file];
        execFileSync(MAESTRO, words, { stdio: 'inherit' });
      };
      const began = Date.now();
      const say = (what: string) =>
        report(`- ${name} (${Math.round((Date.now() - began) / 1000)} s): ${what}`);
      try {
        say(`${await CHECKS[name]?.({ appId, iphone, maestro })}`);
      } catch (error) {
        right = false;
        say(`FAILED: ${error instanceof Error ? error.message : String(error)}`);
        picture(path.join(folder, `${name}.png`));
      } finally {
        // Not before the picture, which shows what the flow saw.
        if (name === SMALL) ownDisplay();
      }
    }
  } finally {
    airplane(false);
  }
  console.log(losses());
  return right ? 0 : 1;
}

process.exitCode = await main();
