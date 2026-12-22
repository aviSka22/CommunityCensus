/** @jest-environment node */
import * as fs from 'node:fs';

import { NoCipher, readCipherVersion, type Database } from './database';
import { withFile } from './device-index';
import { currentName, keptName } from './member-files';
import { failing, Killed, mustBeOpen, PhoneFolder } from './node/phone';
import { toHex } from './hex';
import { openFile } from './migrations/runner';
import { STEPS, STRUCTURE_VERSION } from './migrations/steps';
import { nodeSha256 } from './node';
import { verifyHashes } from './verify-hashes';

const ANNA = 'anna';
const FILE = currentName(ANNA);
const KEPT = keptName(ANNA, 1);
const FIRST_KEY = `dbkey.${ANNA}`;

/** What S06's Save writes, as far as the storage cares. */
async function putRecord(database: Database, id: string): Promise<void> {
  const bytes = new TextEncoder().encode(`{"record_id":"${id}"}`);
  const hash = toHex(await nodeSha256(bytes));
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
const idsIn = async (database: Database) =>
  (await database.all<{ id: string }>('SELECT id FROM record ORDER BY id')).map(({ id }) => id);

/** A phone on which Anna saved three households, ended by the system: the log is not in the file. */
async function phoneWithRecords(): Promise<PhoneFolder> {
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
async function restart(phone: PhoneFolder, steps = STEPS) {
  const { index, members } = await phone.start(steps);
  return { index, opened: await members.open(ANNA) };
}

/** What a newer app would bring, made up for these tests. */
const NEWEST = STRUCTURE_VERSION + 1;
const NEWER = [...STEPS, { to: NEWEST, statements: ['CREATE TABLE later (key TEXT PRIMARY KEY)'] }];

/** A twin of the phone for each step of `act`, killed there. How many there were. */
async function killedAtEveryStep(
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

/** Spoils a file from its end back to its first page, or that page too. */
function damage(path: string, { withFirstPage = false } = {}): void {
  const file = fs.openSync(path, 'r+');
  const from = withFirstPage ? 0 : 4096;
  fs.writeSync(file, Buffer.alloc(fs.fstatSync(file).size - from, 0x55), 0, undefined, from);
  fs.closeSync(file);
}

/** How the two kinds come about, and the checksums that the kept file must have for ever. */
const KINDS = {
  key_absent: (phone: PhoneFolder) => void phone.keys.delete(FIRST_KEY),
  file_unreadable: (phone: PhoneFolder) => {
    damage(phone.path(FILE), { withFirstPage: true });
    damage(phone.path(`${FILE}-wal`));
  },
} as const;
const kinds = Object.keys(KINDS) as (keyof typeof KINDS)[];

describe('a member and a phone', () => {
  it('makes a file and a key at the first sign-in, and finds both again', async () => {
    const phone = await phoneWithRecords();
    const key = phone.keys.get(FIRST_KEY);
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    const { index, opened } = await restart(phone);
    expect(await idsIn(mustBeOpen(opened).database)).toEqual(['one', 'three', 'two']);
    expect(phone.keys).toEqual(new Map([[FIRST_KEY, key]]));
    expect(index.of(ANNA)).toEqual({
      files: [
        { fileNo: 1, structure: STRUCTURE_VERSION, waiting: 3, saidCorrupt: false, kept: null },
      ],
      refReservedTo: 10,
      restartAsked: false,
    });
  });

  it('uses a key that an earlier installation left, and never writes over it', async () => {
    const phone = new PhoneFolder();
    phone.keys.set(FIRST_KEY, 'ab'.repeat(32));
    mustBeOpen((await restart(phone)).opened);
    expect(phone.keys).toEqual(new Map([[FIRST_KEY, 'ab'.repeat(32)]]));
  });

  it('gives a second member an empty file, and leaves the first one as it is', async () => {
    const phone = await phoneWithRecords();
    const { index, members } = await phone.start();
    const before = phone.look();
    const key = phone.keys.get(FIRST_KEY);
    const bela = mustBeOpen(await members.open('bela'));
    expect(await idsIn(bela.database)).toEqual([]);
    expect(phone.look()).toMatchObject({
      [FILE]: before[FILE],
      [`${FILE}-wal`]: before[`${FILE}-wal`],
    });
    expect(phone.keys.get(FIRST_KEY)).toBe(key);
    expect(phone.keys.get('dbkey.bela')).not.toBe(key);
    expect(index.of(ANNA).files[0]?.waiting).toBe(3);
  });

  it('counts again from the file when the app stopped between a save and the count', async () => {
    const phone = await phoneWithRecords();
    const { index } = await phone.start();
    await index.change(ANNA, (here) => withFile(here, 1, { waiting: 0 }));
    expect((await restart(phone)).index.of(ANNA).files[0]?.waiting).toBe(3);
  });
});

describe('before a file is set aside', () => {
  it('asks a silent key store three times, and changes nothing', async () => {
    const phone = await phoneWithRecords();
    const before = phone.look();
    const { index, members } = await phone.start();
    let asked = 0;
    phone.fault = (step) => {
      if (!step.startsWith('key')) return;
      asked += 1;
      throw new Error('locked');
    };
    expect(await members.open(ANNA)).toBe('no_answer');
    expect(asked).toBe(3);
    expect(await members.open(ANNA)).toBe('no_answer');
    const { 'device-index.db': _index, ...files } = phone.look();
    const { 'device-index.db': _before, ...filesBefore } = before;
    expect(files).toEqual(filesBefore);
    expect(index.of(ANNA)).toMatchObject({ restartAsked: true, files: [{ kept: null }] });
    // The key store answers again, and it is as if nothing was.
    phone.fault = () => undefined;
    expect(await idsIn(mustBeOpen(await members.open(ANNA)).database)).toHaveLength(3);
    expect(index.of(ANNA).restartAsked).toBe(false);
  });

  it("carries on when only the file's own key stays silent after the restart", async () => {
    const phone = await phoneWithRecords();
    phone.fault = (step) => {
      if (step === `key? ${FIRST_KEY}`) throw new Error('locked');
    };
    const { members } = await phone.start();
    expect(await members.open(ANNA)).toBe('no_answer');
    // Trying again is no restart.
    expect(await members.open(ANNA)).toBe('no_answer');
    const { index, opened } = await restart(phone);
    expect(await idsIn(mustBeOpen(opened).database)).toEqual([]);
    expect(index.of(ANNA).files[0]?.kept?.because).toBe('key_absent');
  });

  it('makes no fresh file while the key store cannot keep a key', async () => {
    const phone = await phoneWithRecords();
    phone.keys.delete(FIRST_KEY);
    phone.fault = (step) => {
      if (step.startsWith('key!')) throw new Error('locked');
    };
    for (let start = 0; start < 3; start += 1) {
      expect((await restart(phone)).opened).toBe('no_answer');
    }
    expect(Object.keys(phone.look()).sort()).toEqual(['device-index.db', FILE, `${FILE}-wal`]);
  });

  it.each([
    ['a full phone', 13],
    ['an I/O error', 10],
  ])('never sets a file aside for %s', async (_what, code) => {
    const phone = await phoneWithRecords();
    const { 'device-index.db': _index, ...before } = phone.look();
    for (const step of [/^open member/, /cipher_version/, /user_version/, /count\(\*\)/]) {
      phone.fault = (now) => {
        if (!now.startsWith('device-index') && !now.startsWith('open :memory:'))
          failing(step, code)(now);
      };
      for (let start = 0; start < 3; start += 1) {
        expect((await restart(phone)).opened).toBe('no_answer');
        const { 'device-index.db': _now, ...after } = phone.look();
        expect(after).toEqual(before);
      }
    }
    phone.fault = () => undefined;
    expect(await idsIn(mustBeOpen((await restart(phone)).opened).database)).toHaveLength(3);
  });
});

it.each([
  ['once', (call: number, at: number) => call === at],
  ['from then on', (call: number, at: number) => call >= at],
])(
  'takes no file for a lost one when the folder cannot be read, %s',
  async (_how, fails) => {
    const phone = await phoneWithRecords();
    let at = 0;
    let calls: number;
    do {
      at += 1;
      calls = 0;
      const twin = phone.twin();
      // With a change of the structure, which looks into the folder most.
      const { members } = await twin.start(NEWER);
      twin.cannotList = () => fails(++calls, at);
      const opened = await members.open(ANNA);
      if (typeof opened !== 'string') await opened.database.close();
      twin.cannotList = () => false;
      const { index, opened: next } = await restart(twin, NEWER);
      const { database, structure } = mustBeOpen(next);
      expect(await idsIn(database)).toEqual(['one', 'three', 'two']);
      expect(structure).toBe(NEWEST);
      expect(index.of(ANNA).files).toMatchObject([{ fileNo: 1, waiting: 3, kept: null }]);
      await database.close();
    } while (calls >= at);
    expect(at).toBeGreaterThan(15);
  },
  60_000,
);

describe.each(kinds)('a file that will not open: %s', (kind) => {
  it('is kept with the same bytes, and collection carries on in a fresh one', async () => {
    const phone = await phoneWithRecords();
    KINDS[kind](phone);
    const before = phone.look();
    const keysBefore = new Map(phone.keys);
    const { index, opened } = await restart(phone);
    const fresh = mustBeOpen(opened);
    expect(fresh.references.usedTo).toBe(10);
    await putRecord(fresh.database, 'four');
    const after = phone.look();
    expect(after[KEPT]).toBe(before[FILE]);
    expect(after[`${KEPT}-wal`]).toBe(before[`${FILE}-wal`]);
    for (const [name, value] of keysBefore) expect(phone.keys.get(name)).toBe(value);
    expect(phone.keys.get(`${FIRST_KEY}.2`)).toMatch(/^[0-9a-f]{64}$/);
    expect(index.of(ANNA)).toEqual({
      files: [
        {
          fileNo: 1,
          structure: STRUCTURE_VERSION,
          waiting: 3,
          saidCorrupt: false,
          kept: { because: kind, memberKnows: false, opensAgain: false },
        },
        { fileNo: 2, structure: STRUCTURE_VERSION, waiting: 0, saidCorrupt: false, kept: null },
      ],
      refReservedTo: 10,
      restartAsked: false,
    });
  });

  it('ends the same, wherever the app is killed', async () => {
    let kills = 0;
    for (let at = 1; ; at += 1) {
      const phone = await phoneWithRecords();
      KINDS[kind](phone);
      const before = phone.look();
      let step = 0;
      phone.fault = () => {
        step += 1;
        if (step === at) phone.kill();
      };
      const wasKilled = await restart(phone).then(
        () => false,
        () => true,
      );
      phone.fault = () => undefined;
      const { index, opened } = await restart(phone);
      if (step < at) break;
      expect(wasKilled || step === at).toBe(true);
      kills += 1;
      expect(await idsIn(mustBeOpen(opened).database)).toEqual([]);
      const after = phone.look();
      expect(after[KEPT]).toBe(before[FILE]);
      expect(after[`${KEPT}-wal`]).toBe(before[`${FILE}-wal`]);
      expect(Object.keys(after).filter((name) => name.includes('closing'))).toEqual([]);
      expect(index.of(ANNA).files.map((file) => file.kept?.because ?? 'current')).toEqual([
        kind,
        'current',
      ]);
    }
    expect(kills).toBeGreaterThan(20);
  }, 60_000);
});

describe('a file that is kept aside', () => {
  async function phoneWithKeptFile() {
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

  it('opens again when its key returns, and the member stays in the current file', async () => {
    const { phone, key } = await phoneWithKeptFile();
    phone.keys.set(FIRST_KEY, key);
    const { [FILE]: current } = phone.look();
    const { index, opened } = await restart(phone);
    expect(await idsIn(mustBeOpen(opened).database)).toEqual(['four']);
    expect(phone.look()[FILE]).toBe(current);
    expect(index.of(ANNA).files).toMatchObject([
      { fileNo: 1, waiting: 3, kept: { because: 'key_absent', opensAgain: true } },
      { fileNo: 2, waiting: 1, kept: null },
    ]);
    const kept = await openFile(phone.parts(), KEPT, key, false);
    if (kept === 'newer') throw new Error('It is not newer.');
    expect(await verifyHashes(kept.connection, nodeSha256)).toEqual({ looked: 3, wrong: [] });
    // It needs no second look. Its records are sent by the sync engine (S16).
    const steps: string[] = [];
    phone.fault = (step) => void steps.push(step);
    await restart(phone);
    expect(steps).not.toContain(`open ${KEPT}`);
  });

  it('is tried at every start, and does not change while it stays closed', async () => {
    const { phone, key } = await phoneWithKeptFile();
    // The key is there again, but now the file is damaged, and its first page is not.
    phone.keys.set(FIRST_KEY, key);
    damage(phone.path(KEPT));
    const { [KEPT]: before } = phone.look();
    for (let start = 0; start < 3; start += 1) {
      const steps: string[] = [];
      phone.fault = (step) => void steps.push(step);
      const { index } = await restart(phone);
      expect(steps).toContain(`open ${KEPT}`);
      expect(phone.look()[KEPT]).toBe(before);
      expect(index.of(ANNA).files[0]).toMatchObject({ waiting: 3, kept: { opensAgain: false } });
    }
  });

  it('is not lost when its change fails and the app is killed while it is put back', async () => {
    const { phone, key } = await phoneWithKeptFile();
    phone.keys.set(FIRST_KEY, key);
    const kills = await killedAtEveryStep(
      phone,
      (twin) => restart(twin, NEWER),
      async (twin) => {
        const { index, opened } = await restart(twin, NEWER);
        const { database } = mustBeOpen(opened);
        expect(await idsIn(database)).toEqual(['four']);
        await database.close();
        expect(index.of(ANNA).files).toMatchObject([
          { fileNo: 1, waiting: 3, kept: { opensAgain: true } },
          { fileNo: 2, waiting: 1, kept: null },
        ]);
      },
      failing(/^member-anna\.set-aside-1\.db: CREATE TABLE later/),
    );
    expect(kills).toBeGreaterThan(40);
  }, 60_000);

  it('can be followed by another, with a number and a key of its own', async () => {
    const { phone } = await phoneWithKeptFile();
    phone.keys.delete(`${FIRST_KEY}.2`);
    const { index, opened } = await restart(phone);
    expect(await idsIn(mustBeOpen(opened).database)).toEqual([]);
    expect(index.of(ANNA).files.map(({ fileNo, waiting }) => [fileNo, waiting])).toEqual([
      [1, 3],
      [2, 1],
      [3, 0],
    ]);
    expect(Object.keys(phone.look())).toEqual(
      expect.arrayContaining([FILE, KEPT, keptName(ANNA, 2)]),
    );
    expect(phone.keys.has(`${FIRST_KEY}.3`)).toBe(true);
  });

  it('leaves the current file where it is, even when the kept one is gone', async () => {
    const { phone } = await phoneWithKeptFile();
    fs.unlinkSync(phone.path(KEPT));
    expect(await idsIn(mustBeOpen((await restart(phone)).opened).database)).toEqual(['four']);
    expect(phone.look()).not.toHaveProperty([KEPT]);
  });

  it('is still known when the index is lost, and no reference is given out again', async () => {
    const { phone } = await phoneWithKeptFile();
    fs.writeFileSync(phone.path('device-index.db'), Buffer.alloc(8192, 0x55));
    const { index, opened } = await restart(phone);
    const current = mustBeOpen(opened);
    expect(await idsIn(current.database)).toEqual(['four']);
    expect(current.references.usedTo).toBe(10_000);
    expect(index.of(ANNA).files.map(({ fileNo, kept }) => [fileNo, kept !== null])).toEqual([
      [1, true],
      [2, false],
    ]);
    expect(phone.look()).toHaveProperty(['device-index.set-aside-1.db']);
  });
});

it('sets one file aside, and its copy with it, when the key goes in the middle of a change', async () => {
  const phone = await phoneWithRecords();
  const key = phone.keys.get(FIRST_KEY) ?? '';
  phone.fault = (step) => {
    if (step === `remove ${FILE}.pre-v${NEWEST}`) phone.kill();
  };
  await restart(phone, NEWER).catch(() => undefined);
  phone.keys.delete(FIRST_KEY);
  phone.fault = () => undefined;
  expect(phone.look()).toHaveProperty([`${FILE}.pre-v${NEWEST}`]);
  const kills = await killedAtEveryStep(
    phone,
    (twin) => restart(twin, NEWER),
    async (twin) => {
      const { database } = mustBeOpen((await restart(twin, NEWER)).opened);
      expect(await idsIn(database)).toEqual([]);
      await database.close();
      twin.keys.set(FIRST_KEY, key);
      const { index, opened } = await restart(twin, NEWER);
      await mustBeOpen(opened).database.close();
      expect(index.of(ANNA).files).toMatchObject([
        { fileNo: 1, waiting: 3, kept: { because: 'key_absent', opensAgain: true } },
        { fileNo: 2, kept: null },
      ]);
    },
  );
  expect(kills).toBeGreaterThan(20);
}, 60_000);

it('acts at the next start, and not before, on a file that is corrupt in use', async () => {
  const phone = await phoneWithRecords();
  const { index, members } = await phone.start();
  const { database } = mustBeOpen(await members.open(ANNA));
  phone.fault = failing(/^member-anna.db: SELECT id/, 11);
  await expect(idsIn(database)).rejects.toThrow('storage unreadable');
  phone.fault = () => undefined;
  await index.change(ANNA, (here) => here);
  // It is still the member's file for as long as the app runs.
  expect(await idsIn(database)).toHaveLength(3);
  expect(index.of(ANNA).files[0]).toMatchObject({ saidCorrupt: true, kept: null });
  const again = await restart(phone);
  expect(await idsIn(mustBeOpen(again.opened).database)).toEqual([]);
  expect(again.index.of(ANNA).files[0]).toMatchObject({
    saidCorrupt: false,
    kept: { because: 'file_unreadable' },
  });
});

it('does not take a file that lost its content for a new one', async () => {
  const phone = await phoneWithRecords();
  // The tables are only in the log until the app is closed.
  fs.truncateSync(phone.path(`${FILE}-wal`), 0);
  const { index, opened } = await restart(phone);
  expect(await idsIn(mustBeOpen(opened).database)).toEqual([]);
  expect(index.of(ANNA).files).toMatchObject([
    { fileNo: 1, waiting: 3, kept: { because: 'file_unreadable' } },
    { fileNo: 2 },
  ]);
});

it.each([
  ['is empty beside its log', (path: string) => fs.truncateSync(path, 0)],
  ['is gone', (path: string) => fs.unlinkSync(path)],
])('keeps the log of a file that %s', async (_what, lose) => {
  const phone = await phoneWithRecords();
  const { [`${FILE}-wal`]: log } = phone.look();
  lose(phone.path(FILE));
  const { index, opened } = await restart(phone);
  expect(await idsIn(mustBeOpen(opened).database)).toEqual([]);
  expect(phone.look()[`${KEPT}-wal`]).toBe(log);
  expect(index.of(ANNA).files[0]).toMatchObject({
    waiting: 3,
    kept: { because: 'file_unreadable' },
  });
  await restart(phone);
  expect(phone.look()[`${KEPT}-wal`]).toBe(log);
});

it('writes nothing to a file of a newer app', async () => {
  const phone = await phoneWithRecords();
  const { members } = await phone.start(NEWER);
  const { database } = mustBeOpen(await members.open(ANNA));
  await database.close();
  const before = phone.look();
  expect((await restart(phone)).opened).toBe('newer');
  expect(phone.look()).toEqual(before);
});

it('refuses a build without a cipher, before a member and with one', async () => {
  const phone = await phoneWithRecords();
  phone.hasCipher = false;
  await expect(readCipherVersion(phone.parts().storage)).rejects.toThrow(NoCipher);
  const before = phone.look();
  await expect(restart(phone)).rejects.toThrow(NoCipher);
  expect(phone.look()).toEqual(before);
});
