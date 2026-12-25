import { createHash } from 'node:crypto';
import * as fs from 'node:fs';

import type { Database } from './database';
import { withFile } from './device-index';
import { currentName, keptName } from './member-files';
import { STEPS } from './migrations/steps';
import { Killed, mustBeOpen, PhoneFolder } from './node/phone';
import type { Value } from './ports';

/** For the tests of the files on a phone. */
export const ANNA = 'anna';
export const FILE = currentName(ANNA);
export const KEPT = keptName(ANNA, 1);
export const FIRST_KEY = `dbkey.${ANNA}`;

/** What S06's Save writes, as far as the storage cares. It has its turn from the call on. */
export async function putRecord(database: Database, id: string): Promise<void> {
  const bytes = new TextEncoder().encode(`{"record_id":"${id}"}`);
  const hash = createHash('sha256').update(bytes).digest('hex');
  await database.write(async ({ run }) => {
    await run(
      `INSERT INTO record (id, reference, state, latest_rev, form_version, village_id, first_saved_at, last_saved_at)
       VALUES (?, ?, 'saved', 1, 1, 'v', 't', 't')`,
      id,
      id,
    );
    await run('INSERT INTO revision VALUES (?, 1, ?, ?, 1, ?)', id, bytes, hash, 't');
  });
}

/**
 * Another state, or another flag, than the moves of the household have led to: for what is counted
 * and shown of it. The moves themselves are proven where they are made.
 */
export async function setRecord(
  database: Database,
  id: string,
  columns: Readonly<Record<string, Value>>,
): Promise<void> {
  const set = Object.keys(columns).map((name) => `${name} = ?`);
  await database.write(({ run }) =>
    run(`UPDATE record SET ${set.join(', ')} WHERE id = ?`, ...Object.values(columns), id),
  );
}
export const idsIn = async (database: Database) =>
  (await database.all<{ id: string }>('SELECT id FROM record ORDER BY id')).map(({ id }) => id);

/** A phone on which Anna saved three households, ended by the system: the log is not in the file. */
export async function phoneWithRecords(): Promise<PhoneFolder> {
  const phone = new PhoneFolder();
  const { index, members } = await phone.start();
  const { database } = mustBeOpen(await members.open(ANNA));
  for (const id of ['one', 'two', 'three']) await putRecord(database, id);
  await index.change(ANNA, (here) => ({
    ...withFile(here, 1, { waiting: 3 }),
    refReservedTo: 10,
  }));
  expect(() => phone.kill()).toThrow(Killed);
  return phone;
}

/** The app started again, as often as it is asked. */
export async function restart(phone: PhoneFolder, steps = STEPS) {
  const { index, members } = await phone.start(steps);
  return { index, opened: await members.open(ANNA) };
}

/** The same phone, where that file is set aside for its key, and one household is in a fresh one. */
export async function phoneWithKeptFile() {
  const phone = await phoneWithRecords();
  // Opened and closed once more, so that nothing is in the log and the file is whole in itself.
  await mustBeOpen((await restart(phone)).opened).database.close();
  const key = phone.keys.get(FIRST_KEY) ?? '';
  phone.keys.delete(FIRST_KEY);
  const { index, opened } = await restart(phone);
  const { database } = mustBeOpen(opened);
  await putRecord(database, 'four');
  await index.change(ANNA, (here) => withFile(here, 2, { waiting: 1 }));
  await database.close();
  return { phone, key };
}

/** A twin of the phone for each step of `act`, killed there. How many there were. */
export async function killedAtEveryStep(
  phone: PhoneFolder,
  act: (twin: PhoneFolder) => Promise<unknown>,
  afterwards: (twin: PhoneFolder) => Promise<void>,
  fault: (step: string) => void = () => undefined,
): Promise<number> {
  for (let at = 1; ; at += 1) {
    const twin = phone.twin();
    let step = 0;
    twin.fault = (now) => {
      step += 1;
      if (step === at) twin.kill();
      fault(now);
    };
    await act(twin).catch(() => undefined);
    if (step < at) return at - 1;
    twin.fault = () => undefined;
    await afterwards(twin);
  }
}

/** Hears every step, and counts the connections that stand open on each file. */
export function watch(phone: PhoneFolder, hear: (step: string) => void = () => undefined) {
  const open = new Map<string, number>();
  const seen = { most: 0, steps: [] as string[] };
  phone.fault = (step) => {
    seen.steps.push(step);
    hear(step);
    const opened = /^open (.+)$/.exec(step)?.[1];
    const name = opened ?? /^(.+): close$/.exec(step)?.[1];
    if (name === undefined || name === ':memory:') return;
    open.set(name, (open.get(name) ?? 0) + (opened === undefined ? -1 : 1));
    seen.most = Math.max(seen.most, open.get(name) ?? 0);
  };
  return { seen, openOn: (name: string) => open.get(name) ?? 0 };
}

/** Spoils a file from its end back to its first page, or that page too. */
export function damage(path: string, { withFirstPage = false } = {}): void {
  const file = fs.openSync(path, 'r+');
  const from = withFirstPage ? 0 : 4096;
  fs.writeSync(file, Buffer.alloc(fs.fstatSync(file).size - from, 0x55), 0, undefined, from);
  fs.closeSync(file);
}
