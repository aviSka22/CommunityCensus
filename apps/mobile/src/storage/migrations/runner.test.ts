/** @jest-environment node */
import { createHash } from 'node:crypto';
import { statSync } from 'node:fs';

import { currentName } from '../member-files';
import { failing, mustBeOpen, PhoneFolder } from '../node/phone';
import type { Database } from '../database';

import { openFile, type Step } from './runner';
import { STEPS, STRUCTURE_VERSION } from './steps';

const FILE = currentName('anna');
const COPY = `${FILE}.pre-v2`;
const RECORDS = 500;

/** The structure that the first phones have. */
const FIRST = STEPS.slice(0, 1);
/** Made up for this test, in place of the app's own second step. */
const SECOND: Step = {
  to: 2,
  statements: ['CREATE TABLE later (key TEXT PRIMARY KEY)', "INSERT INTO later VALUES ('there')"],
};
const BOTH = [...FIRST, SECOND];

const openAnna = async (phone: PhoneFolder, steps: readonly Step[]) => {
  const { index, members } = await phone.start(steps);
  return { index, opened: await members.open('anna') };
};
const recordsIn = async (database: Database) =>
  (await database.all<{ n: number }>('SELECT count(*) AS n FROM revision'))[0]?.n;

/** A phone with saved revisions on structure 1. The hash is of the text `{"no":<n>}`. */
async function phoneOnOne(hash = (right: string) => right, records = RECORDS) {
  const phone = new PhoneFolder();
  const { database } = mustBeOpen((await openAnna(phone, FIRST)).opened);
  await database.write(async ({ run }) => {
    for (let no = 0; no < records; no += 1) {
      const bytes = new TextEncoder().encode(`{"no":${no}}`);
      const right = createHash('sha256').update(bytes).digest('hex');
      await run(
        "INSERT INTO revision VALUES (?, 1, ?, ?, 1, 't')",
        `r${no}`,
        bytes,
        no === 250 ? hash(right) : right,
      );
    }
  });
  await database.close();
  return phone;
}

it('has one step for each version, up to the one that the build knows', () => {
  const versions = Array.from({ length: STRUCTURE_VERSION }, (_, at) => at + 1);
  expect(STEPS.map(({ to }) => to)).toEqual(versions);
});

it('changes the structure once every hash is verified, and only then removes the copy', async () => {
  const phone = await phoneOnOne();
  const steps: string[] = [];
  phone.fault = (step) => void steps.push(step);
  const { index, opened } = await openAnna(phone, BOTH);
  const { database, structure } = mustBeOpen(opened);
  expect(structure).toBe(2);
  expect(index.of('anna').files[0]?.structure).toBe(2);
  expect(await database.all('SELECT key FROM later')).toEqual([{ key: 'there' }]);
  expect(await recordsIn(database)).toBe(RECORDS);
  const at = (step: RegExp) => steps.findLastIndex((one) => step.test(one));
  const removed = at(/^remove member-anna\.db\.pre-v2$/);
  expect(at(/^copy /)).toBeLessThan(at(/CREATE TABLE later/));
  expect(at(/CREATE TABLE later/)).toBeLessThan(at(/FROM revision\s+WHERE rowid/));
  expect(at(/FROM revision\s+WHERE rowid/)).toBeLessThan(removed);
  expect(Object.keys(phone.look()).filter((name) => name.includes('pre-v'))).toEqual([]);
});

it.each([
  ['the last statement fails', failing(/INSERT INTO later/)],
  ['a commit fails for a full phone', failing(/^member-anna.db: COMMIT/, 13)],
  ['the verification cannot read', failing(/FROM revision\s+WHERE rowid/, 11)],
])('puts the copy back when %s, and collects on the old structure', async (_what, fault) => {
  const phone = await phoneOnOne();
  const { [FILE]: before } = phone.look();
  phone.fault = fault;
  const { opened } = await openAnna(phone, BOTH);
  phone.fault = () => undefined;
  const { database, structure } = mustBeOpen(opened);
  expect(structure).toBe(1);
  expect(await recordsIn(database)).toBe(RECORDS);
  await database.close();
  expect(phone.look()[FILE]).toBe(before);
  expect(phone.look()).not.toHaveProperty([COPY]);
  // The next start tries again.
  expect(mustBeOpen((await openAnna(phone, BOTH)).opened).structure).toBe(2);
});

it('puts the copy back when one hash of 500 is wrong', async () => {
  const phone = await phoneOnOne(() => '0'.repeat(64));
  const { [FILE]: before } = phone.look();
  const { database, structure } = mustBeOpen((await openAnna(phone, BOTH)).opened);
  expect(structure).toBe(1);
  await database.close();
  expect(phone.look()[FILE]).toBe(before);
});

it('looks again at a change whose end it did not see', async () => {
  const phone = await phoneOnOne(() => '0'.repeat(64));
  phone.fault = (step) => {
    if (/FROM revision\s+WHERE rowid/.test(step)) phone.kill();
  };
  await expect(openAnna(phone, BOTH)).resolves.toBeDefined();
  phone.fault = () => undefined;
  expect(phone.look()).toHaveProperty([COPY]);
  expect(mustBeOpen((await openAnna(phone, BOTH)).opened).structure).toBe(1);
});

it('changes nothing when the copy is not the same as the file', async () => {
  const phone = await phoneOnOne();
  const parts = phone.parts(BOTH);
  const files = {
    ...parts.files,
    copy: (_from: string, to: string) => Promise.resolve(parts.files.create(to)),
  };
  const key = phone.keys.get('dbkey.anna') ?? '';
  const file = await openFile({ ...parts, files }, FILE, key, false);
  expect(file).toMatchObject({ structure: 1 });
  expect(Object.keys(phone.look()).filter((name) => name.includes('pre-v'))).toEqual([]);
});

it('does not start without room for the copy', async () => {
  const phone = await phoneOnOne();
  const { [FILE]: before } = phone.look();
  phone.freeBytes = 2 * statSync(phone.path(FILE)).size + 10 * 1024 * 1024 - 1;
  const steps: string[] = [];
  phone.fault = (step) => void steps.push(step);
  const { database, structure } = mustBeOpen((await openAnna(phone, BOTH)).opened);
  expect(structure).toBe(1);
  await database.close();
  expect(steps.filter((step) => /^copy|later/.test(step))).toEqual([]);
  expect(phone.look()[FILE]).toBe(before);
  phone.freeBytes += 1;
  expect(mustBeOpen((await openAnna(phone, BOTH)).opened).structure).toBe(2);
});

it.each([
  ['goes well', RECORDS, () => undefined],
  ['fails at its last statement', 5, failing(/INSERT INTO later/)],
  ['fails for a full phone', 5, failing(/^member-anna.db: COMMIT/, 13)],
])(
  'loses nothing wherever the app is killed when a change %s',
  async (_what, records, fault) => {
    const phone = await phoneOnOne(undefined, records);
    let kills = 0;
    // Every phone is killed one step later than the one before.
    for (let at = 1; ; at += 1) {
      let step = 0;
      const other = phone.twin();
      other.fault = (now) => {
        step += 1;
        if (step === at) other.kill();
        fault(now);
      };
      await openAnna(other, BOTH).catch(() => undefined);
      if (step < at) break;
      kills += 1;
      // What was wrong may be wrong for one start more, and then the change is finished.
      other.fault = fault;
      const between = mustBeOpen((await openAnna(other, BOTH)).opened);
      expect(await recordsIn(between.database)).toBe(records);
      await between.database.close();
      other.fault = () => undefined;
      const { database, structure } = mustBeOpen((await openAnna(other, BOTH)).opened);
      expect(structure).toBe(2);
      expect(await recordsIn(database)).toBe(records);
      expect(await database.all('SELECT key FROM later')).toHaveLength(1);
      expect(Object.keys(other.look()).filter((name) => /pre-v|closing|aside/.test(name))).toEqual(
        [],
      );
      await database.close();
    }
    expect(kills).toBeGreaterThan(30);
  },
  60_000,
);
