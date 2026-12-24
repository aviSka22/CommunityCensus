/** @jest-environment node */
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as wait } from 'node:timers/promises';

import { STEPS, type Step } from '@/services/form-engine';
import { PhoneFolder } from '@/storage/node/phone';

import type { Standing } from './answer-until-killed';
import { stepOfPage, type Page } from './pages';
import { appOn, familyOf, fillUpTo, openNewest, quiet } from './testing';

const KILLS = 20;
const AT_ONCE = 4;
/** One write takes about as long. */
const LONGEST_WAIT_MS = 4;

const APP = join(__dirname, '../../..');
const ARGUMENTS = [
  // Node says of each start that it had to find out for itself that the file is a module.
  '--disable-warning=MODULE_TYPELESS_PACKAGE_JSON',
  '--import',
  join(APP, 'src/storage/node/typescript.mjs'),
  join(__dirname, 'answer-until-killed.ts'),
];

const BEGINS: Readonly<Record<Step, Page>> = {
  consent: 'meeting',
  place: 'place',
  household: 'household',
  members: 'members',
  review: 'review',
};
/** A family of five, up to the beginning of a step. */
async function phoneAt(step: Step): Promise<PhoneFolder> {
  const phone = new PhoneFolder();
  const app = await appOn(phone);
  await fillUpTo(app, step === 'members' ? 'respondent' : BEGINS[step], familyOf(5));
  // Every card is filled in here, so that the form can go on to who answers, and come back.
  if (step === 'members') app.flow.back();
  await quiet();
  expect(app.flow.state().page).toBe(BEGINS[step]);
  return phone;
}

/**
 * Lets the app fill in its step on this phone until `isTime` says so of what it showed, and kills
 * it a moment later. Gives what it had said to be on the storage, with all that it showed since.
 */
async function killedOn(phone: PhoneFolder, isTime: (standing: Standing) => boolean) {
  const child = spawn(
    process.execPath,
    [...ARGUMENTS, phone.folder, JSON.stringify(Object.fromEntries(phone.keys))],
    { cwd: APP, stdio: ['ignore', 'pipe', 'inherit'] },
  );
  const ended = new Promise((resolve) => child.once('close', (_code, signal) => resolve(signal)));
  let said: Standing[] = [];
  let isKillComing = false;
  createInterface({ input: child.stdout }).on('line', (line) => {
    // The kill can cut off the last line. What that was to say was not written yet.
    if (!line.endsWith('}')) return;
    const standing = JSON.parse(line) as Standing;
    said = standing.is === 'kept' ? [standing] : [...said, standing];
    if (isKillComing || !isTime(standing)) return;
    isKillComing = true;
    void wait(Math.random() * LONGEST_WAIT_MS).then(() => child.kill('SIGKILL'));
  });
  // It never ends by a fault of its own.
  expect(await ended).toBe('SIGKILL');
  return said;
}

/** How often the app says something in one round of this step. */
async function lengthOf(prepared: PhoneFolder): Promise<number> {
  let lines = 0;
  await killedOn(prepared.twin(), ({ round }) => {
    if (round === 0) lines += 1;
    return round > 0;
  });
  return lines;
}

it(`loses nothing but the answer under way in ${KILLS} kills at each step of a family of five`, async () => {
  const counted = STEPS.map((step) => ({ step, kills: 0, underWay: 0, written: 0 }));
  async function kill(at: number, prepared: PhoneFolder, length: number): Promise<void> {
    const count = counted[at]!;
    const phone = prepared.twin();
    // Anywhere in two rounds, of which the second one changes every answer of the first.
    let left = Math.floor(Math.random() * 2 * length);
    const said = await killedOn(phone, () => left-- === 0);
    const { flow, store } = await appOn(phone);
    expect(await store.listDrafts()).toHaveLength(1);
    await openNewest(flow);
    const { page, look, atHome, place, answers, persons } = flow.state();
    const found = { page, look, atHome, place, answers, persons };
    const all = said.map(({ is: _is, round: _round, ...standing }) => standing);
    expect([count.step, all]).toEqual([count.step, expect.arrayContaining([found])]);
    expect([count.step, stepOfPage(page)]).toEqual([count.step, count.step]);
    count.kills += 1;
    if (all.length > 1) count.underWay += 1;
    // The newest that it can be, where the same was shown twice.
    const texts = all.map((standing) => JSON.stringify(standing));
    if (texts.lastIndexOf(JSON.stringify(found)) > 0) count.written += 1;
  }

  const waiting: (() => Promise<void>)[] = [];
  for (const [at, step] of STEPS.entries()) {
    const prepared = await phoneAt(step);
    const length = await lengthOf(prepared);
    for (let one = 0; one < KILLS; one += 1) waiting.push(() => kill(at, prepared, length));
  }
  async function killAgainAndAgain(): Promise<void> {
    for (let next = waiting.shift(); next !== undefined; next = waiting.shift()) await next();
  }
  await Promise.all(Array.from({ length: AT_ONCE }, killAgainAndAgain));

  expect(counted.map(({ kills }) => kills)).toEqual(STEPS.map(() => KILLS));
  const [underWay, written] = (['underWay', 'written'] as const).map((what) =>
    counted.reduce((sum, count) => sum + count[what], 0),
  );
  // A kill between two answers proves little, so most have to fall on one, on both sides of it.
  expect(underWay).toBeGreaterThan((KILLS * STEPS.length) / 2);
  expect(written).toBeGreaterThan(0);
  expect(written).toBeLessThan(underWay ?? 0);
  // eslint-disable-next-line no-console -- the measured value of the criterion
  console.info(
    counted
      .map(
        ({ step, kills, underWay: under, written: kept }) =>
          `${step}: ${kills} kills, ${under} with an answer under way, ${kept} of them written`,
      )
      .join('\n'),
  );
}, 300_000);
