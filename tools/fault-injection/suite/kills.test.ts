/** The system ends the app at any moment of a run: nothing is lost, and nothing is there twice. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomInt } from 'node:crypto';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import test from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';

import { seededHouseholds, type Household } from '../runner/households';
import { TestPhone } from '../runner/phone';

const KILLS = 100;
const AT_ONCE = 4;
const BATCH = 20;
/** KILL_SEED=<what a failure says> gives the same households and the same moments again. */
const SEED = Number(process.env['KILL_SEED'] ?? randomInt(1_000_000));

/** The parts of a run, by the word that the process says as each begins. */
const PARTS = ['opened', 'asked', 'answered'] as const;
type Part = (typeof PARTS)[number];
const MEANING: Readonly<Record<Part, string>> = {
  opened: 'before the request was with the server',
  asked: 'while the server worked',
  answered: 'while the receipts were checked and written',
};

/** From 0 to 1. It hangs on the seed and on the kill alone, whatever else goes on at the time. */
const chance = (...of: readonly number[]): number =>
  createHash('sha256')
    .update([SEED, ...of].join(' '))
    .digest()
    .readUInt32BE() /
  2 ** 32;

/** From outside so long after a part began, or by itself before a statement after the reply. */
type Kill = { readonly within: Part; readonly after: number } | { readonly before: number };

interface Ended {
  /** When each part began, in milliseconds. */
  readonly began: Readonly<Partial<Record<string, number>>>;
  /** The part in which it was killed. Null when the run was over. */
  readonly within: Part | null;
  readonly statements: number;
}

const RUN = join(import.meta.dirname, '../runner/killed-run.ts');

/** The app opens on this phone in a process of its own and sends, to the end or to the kill. */
async function runApart({ folder }: TestPhone, kill?: Kill): Promise<Ended> {
  const given = [folder.folder, JSON.stringify(Object.fromEntries(folder.keys))];
  if (kill !== undefined && 'before' in kill) given.push(String(kill.before));
  // It is an app and no test: what goes wrong in it stands in the log and in its exit code.
  const flags = process.execArgv.filter((flag) => !flag.startsWith('--test'));
  const child = spawn(process.execPath, [...flags, RUN, ...given], {
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const ended = new Promise<{ code: number | null; signal: string | null }>((resolve) =>
    child.once('close', (code, signal) => resolve({ code, signal })),
  );
  const began: Record<string, number> = {};
  let within: Part | null = null;
  let statements = 0;
  createInterface({ input: child.stdout }).on('line', (line) => {
    const [word = '', count] = line.split(' ');
    began[word] = performance.now();
    within = PARTS.find((part) => part === word) ?? null;
    if (word === 'done') statements = Number(count);
    if (kill !== undefined && 'within' in kill && word === kill.within) {
      void wait(kill.after).then(() => child.kill('SIGKILL'));
    }
  });
  const { code, signal } = await ended;
  // A machine that is short of memory ends one too, and that is no kill of this test.
  const isKilled = kill !== undefined && signal === 'SIGKILL';
  const how = `code ${code}, signal ${signal}, after ${Object.keys(began).join(', ') || 'nothing'}`;
  assert.ok(isKilled || began['done'] !== undefined, `The app ended before its time: ${how}.`);
  return { began, within, statements };
}

/** A few at once, each with its number. */
async function inTurns<T>(count: number, work: (number: number) => Promise<T>): Promise<T[]> {
  const done: T[] = [];
  let next = 0;
  const worker = async () => {
    while (next < count) {
      const number = next;
      next += 1;
      done[number] = await work(number);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  return done;
}

/** New phones, each with a full batch and its app closed. */
async function phonesWith(households: readonly Household[]): Promise<TestPhone[]> {
  const phones: TestPhone[] = [];
  for (let from = 0; from < households.length; from += BATCH) {
    const phone = await TestPhone.with(households.slice(from, from + BATCH));
    await phone.close();
    phones.push(phone);
  }
  return phones;
}

async function mustHaveSentAll(phone: TestPhone): Promise<void> {
  await phone.start();
  await phone.mustHold({ received: BATCH, onServer: BATCH });
  await phone.close();
}

interface Killed {
  readonly within: Part | null;
  /** How many receipts were on the phone's storage then. */
  readonly received: number;
}

/**
 * One kill for each phone. The app is opened again at once, when the server may still be at work
 * on what the killed one had sent. The checks come after all the kills, so that this process has
 * nothing else to do when it is time for one.
 */
async function killEach(
  phones: readonly TestPhone[],
  killOf: (number: number) => Kill,
): Promise<Killed[]> {
  const ended = await inTurns(phones.length, async (number) => {
    const phone = phones[number] as TestPhone;
    const { within } = await runApart(phone, killOf(number));
    const left = phone.twin();
    await runApart(phone);
    return { phone, within, left };
  });
  const killed: Killed[] = [];
  for (const [number, { phone, within, left }] of ended.entries()) {
    try {
      await left.start();
      const { states } = await left.mustBeWhole();
      await left.close();
      await mustHaveSentAll(phone);
      killed.push({ within, received: states.received });
    } catch (error) {
      const how = JSON.stringify(killOf(number));
      throw new Error(`KILL_SEED=${SEED}, kill ${number}, ${how}`, { cause: error });
    }
  }
  return killed;
}

/** Runs that nobody kills: how long each part takes, and how many statements follow the reply. */
async function undisturbed(households: readonly Household[]) {
  const phones = await phonesWith(households);
  const runs = await inTurns(phones.length, (number) => runApart(phones[number] as TestPhone));
  for (const phone of phones) await mustHaveSentAll(phone);
  const length = (from: string, to: string) =>
    runs.reduce((sum, { began }) => sum + (began[to] ?? 0) - (began[from] ?? 0), 0) / runs.length;
  return {
    lengths: {
      opened: length('opened', 'asked'),
      asked: length('asked', 'answered'),
      answered: length('answered', 'done'),
    } satisfies Record<Part, number>,
    statements: Math.min(...runs.map(({ statements }) => statements)),
  };
}

test('kill-during-upload', async (t) => {
  t.diagnostic(`KILL_SEED=${SEED}`);
  const households = seededHouseholds(SEED, KILLS * BATCH);
  const { lengths } = await undisturbed(households.slice(0, 2 * AT_ONCE * BATCH));
  const fell: Record<Part, number> = { opened: 0, asked: 0, answered: 0 };
  let over = 0;
  for (let round = 0; over < KILLS; round += 1) {
    const phones = await phonesWith(households.slice(over * BATCH));
    const done = over;
    const killed = await killEach(phones, (number) => {
      // Each part gets as many, however short it is, and any moment of it is as likely.
      const within = PARTS[(done + number) % PARTS.length] ?? 'asked';
      return { within, after: chance(round, number) * lengths[within] };
    });
    for (const { within } of killed) {
      // A run that was over first is no kill, and another phone takes its place.
      if (within === null) continue;
      fell[within] += 1;
      over += 1;
    }
  }
  for (const part of PARTS) t.diagnostic(`${fell[part]} kills ${MEANING[part]}`);
  assert.ok(Math.min(...Object.values(fell)) >= KILLS / 10, 'A part of the run had too few kills.');
});

test('kill-during-receipt-write', async (t) => {
  t.diagnostic(`KILL_SEED=${SEED}`);
  const households = seededHouseholds(SEED + 1, KILLS * BATCH);
  const { statements } = await undisturbed(households.slice(0, 2 * AT_ONCE * BATCH));
  const killed = await killEach(await phonesWith(households), (number) => ({
    // Spread over all statements between the reply and the end of the run.
    before: Math.floor(((number + chance(number)) / KILLS) * statements),
  }));
  assert.ok(killed.every(({ within }) => within === 'answered'));
  t.diagnostic(`${killed.length} kills, spread over the ${statements} statements after the reply`);
  // Before the first receipt, between any two of them, and after the last.
  const received = new Set(killed.map((one) => one.received));
  assert.equal(received.size, BATCH + 1);
});
