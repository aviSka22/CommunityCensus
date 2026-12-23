/** @jest-environment node */
import * as fs from 'node:fs';

import { openDeviceIndex, withFile, type MemberFile } from './device-index';
import { KEY_STORE_LIMIT_MS } from './key-manager';
import type { LentFile } from './lending';
import { createMemberFiles, currentName, type MemberFiles } from './member-files';
import { STEPS, STRUCTURE_VERSION } from './migrations/steps';
import { failing, mustBeOpen, PhoneFolder } from './node/phone';
import {
  ANNA,
  damage,
  FILE,
  FIRST_KEY,
  idsIn,
  KEPT,
  killedAtEveryStep,
  phoneWithKeptFile,
  phoneWithRecords,
  putRecord,
  watch,
} from './testing';

const BELA = 'bela';
const ALL = ['one', 'three', 'two'];
const NEWER = [
  ...STEPS,
  { to: STRUCTURE_VERSION + 1, statements: ['CREATE TABLE later (key TEXT PRIMARY KEY)'] },
];

/** The app started again. Bela is at work in it now. */
async function startForBela(phone: PhoneFolder) {
  const { index, members } = await phone.start();
  const bela = mustBeOpen(await members.open(BELA));
  return { index, members, bela };
}

function mustBeLent(file: LentFile | null): LentFile {
  if (file === null) throw new Error('The file was not lent.');
  return file;
}

describe('a file in which nobody is at work', () => {
  it('is lent with every household in it, and closed again', async () => {
    const phone = await phoneWithRecords();
    const { index, members } = await startForBela(phone);
    await index.change(ANNA, (here) => withFile(here, 1, { waiting: 0 }));
    const { openOn } = watch(phone);
    const lent = mustBeLent(await members.openToSend(ANNA, 1));
    expect(await idsIn(lent.database)).toEqual(ALL);
    expect(lent).toMatchObject({ structure: STRUCTURE_VERSION, takenBack: { aborted: false } });
    await lent.noteWaiting();
    expect(index.of(ANNA).files[0]?.waiting).toBe(3);
    await lent.close();
    expect(openOn(FILE)).toBe(0);
    expect(await idsIn(mustBeOpen(await members.open(ANNA)).database)).toEqual(ALL);
  });

  it('is lent to one at a time, and then to the next', async () => {
    const { members } = await startForBela(await phoneWithRecords());
    const first = mustBeLent(await members.openToSend(ANNA, 1));
    expect(await members.openToSend(ANNA, 1)).toBeNull();
    await first.close();
    await first.close();
    expect(await members.openToSend(ANNA, 1)).not.toBeNull();
  });

  it('is lent when it was set aside and opens again, beside the one in use', async () => {
    const { phone, key } = await phoneWithKeptFile();
    phone.keys.set(FIRST_KEY, key);
    const { members } = await phone.start();
    const { database } = mustBeOpen(await members.open(ANNA));
    const lent = mustBeLent(await members.openToSend(ANNA, 1));
    expect(await idsIn(lent.database)).toEqual(ALL);
    expect(await idsIn(database)).toEqual(['four']);
  });

  it.each<[string, (phone: PhoneFolder) => void]>([
    ['its key is gone', ({ keys }) => void keys.delete(FIRST_KEY)],
    ['its key is another one', ({ keys }) => void keys.set(FIRST_KEY, 'ab'.repeat(32))],
    [
      'it is damaged',
      (phone) => {
        damage(phone.path(FILE), { withFirstPage: true });
        damage(phone.path(`${FILE}-wal`));
      },
    ],
    ['it has lost its content', (phone) => fs.truncateSync(phone.path(FILE), 0)],
    ['it is gone', (phone) => fs.unlinkSync(phone.path(FILE))],
    [
      'a stop in the middle of a change left a copy beside it',
      (phone) => fs.copyFileSync(phone.path(FILE), phone.path(`${FILE}.pre-v9`)),
    ],
  ])('is not lent, and keeps every byte, where %s', async (_what, spoil) => {
    const phone = await phoneWithRecords();
    spoil(phone);
    const { index, members } = await startForBela(phone);
    const before = [phone.look(), index.of(ANNA)];
    expect(await members.openToSend(ANNA, 1)).toBeNull();
    expect([phone.look(), index.of(ANNA)]).toEqual(before);
  });

  const KEPT_CLOSED = { because: 'key_absent', memberKnows: true, opensAgain: false } as const;
  it.each<[string, Partial<MemberFile>]>([
    ['it never opened before', { structure: null }],
    ['SQLite called it corrupt when it was last in use', { saidCorrupt: true }],
    ['it was set aside and has not opened again', { kept: KEPT_CLOSED }],
  ])('is not even looked at where %s', async (_what, known) => {
    const phone = await phoneWithRecords();
    const { index, members } = await startForBela(phone);
    await index.change(ANNA, (here) => withFile(here, 1, known));
    const { seen } = watch(phone);
    expect(await members.openToSend(ANNA, 1)).toBeNull();
    expect(await members.openToSend(ANNA, 7)).toBeNull();
    expect(await members.openToSend('nobody', 1)).toBeNull();
    expect(seen.steps).toEqual([]);
  });

  it('is not lent where a newer app wrote it', async () => {
    const phone = await phoneWithRecords();
    const { members: ofNewer } = await phone.start(NEWER);
    await mustBeOpen(await ofNewer.open(ANNA)).database.close();
    const { index, members } = await startForBela(phone);
    const before = [phone.look(), index.of(ANNA)];
    expect(await members.openToSend(ANNA, 1)).toBeNull();
    expect([phone.look(), index.of(ANNA)]).toEqual(before);
  });

  it('is not lent where it does not say which structure it has', async () => {
    const phone = await phoneWithRecords();
    const raw = await phone.parts().storage.open(FILE);
    await raw.run(`PRAGMA key = "x'${phone.keys.get(FIRST_KEY) ?? ''}'"`);
    await raw.run('PRAGMA user_version = 0');
    await raw.close();
    const { index, members } = await startForBela(phone);
    const before = [phone.look(), index.of(ANNA)];
    expect(await members.openToSend(ANNA, 1)).toBeNull();
    expect([phone.look(), index.of(ANNA)]).toEqual(before);
  });

  it('keeps every byte whichever step of the opening fails, and is lent when none does', async () => {
    const phone = await phoneWithRecords();
    for (let at = 1; ; at += 1) {
      const twin = phone.twin();
      const { members } = await startForBela(twin);
      const before = twin.look();
      let step = 0;
      const { openOn } = watch(twin, () => {
        step += 1;
        if (step === at) throw new Error('trouble');
      });
      const lent = await members.openToSend(ANNA, 1);
      twin.fault = () => undefined;
      if (lent !== null) {
        expect(await idsIn(lent.database)).toEqual(ALL);
        await lent.close();
        // The key store is asked three times, so its first step may fail.
        if (at === 1) continue;
        expect(at).toBeGreaterThan(8);
        return;
      }
      expect(openOn(FILE)).toBe(0);
      expect(twin.look()).toEqual(before);
      expect(await idsIn(mustBeLent(await members.openToSend(ANNA, 1)).database)).toEqual(ALL);
    }
  });

  it('is lent again where the app was ended while a failed opening was put right', async () => {
    const phone = await phoneWithRecords();
    const kills = await killedAtEveryStep(
      phone,
      async (twin) => (await twin.start()).members.openToSend(ANNA, 1),
      async (twin) => {
        // Anna does not come back. The next one on this phone has her households sent.
        const { members } = await startForBela(twin);
        const lent = mustBeLent(await members.openToSend(ANNA, 1));
        expect(await idsIn(lent.database)).toEqual(ALL);
        await lent.close();
        expect(await idsIn(mustBeOpen(await members.open(ANNA)).database)).toEqual(ALL);
      },
      failing(/^member-anna\.db: PRAGMA user_version/),
    );
    expect(kills).toBeGreaterThan(8);
  });

  it.each([
    ['the one in use', () => phoneWithRecords(), { saidCorrupt: true }],
    [
      'one that was set aside',
      async () => {
        const { phone, key } = await phoneWithKeptFile();
        phone.keys.set(FIRST_KEY, key);
        await mustBeOpen(await (await phone.start()).members.open(ANNA)).database.close();
        return phone;
      },
      { kept: { opensAgain: false } },
    ],
  ])('is lent no more once SQLite calls it corrupt: %s', async (_which, make, known) => {
    const phone = await make();
    const { index, members } = await startForBela(phone);
    const lent = mustBeLent(await members.openToSend(ANNA, 1));
    phone.fault = failing(/^member-anna.*: SELECT id/, 11);
    await expect(idsIn(lent.database)).rejects.toThrow('storage unreadable');
    phone.fault = () => undefined;
    await lent.close();
    await index.change(ANNA, (here) => here);
    expect(index.of(ANNA).files[0]).toMatchObject(known);
    expect(await members.openToSend(ANNA, 1)).toBeNull();
  });
});

describe('the file in which its member is at work', () => {
  it('is never lent, however often it is asked for', async () => {
    const phone = await phoneWithRecords();
    const { members } = await phone.start();
    const { database } = mustBeOpen(await members.open(ANNA));
    const { seen } = watch(phone);
    expect(await members.openToSend(ANNA, 1)).toBeNull();
    expect(seen.steps).toEqual([]);
    expect(await idsIn(database)).toEqual(ALL);
  });

  it('is lent once its member has left it, and not before it is closed', async () => {
    const phone = await phoneWithRecords();
    const { members } = await phone.start();
    const { seen } = watch(phone);
    const { database } = mustBeOpen(await members.open(ANNA));
    // One more is still being saved while somebody else signs in.
    const saved = putRecord(database, 'four');
    const closed = database.close();
    const lent = mustBeLent(await members.openToSend(ANNA, 1));
    expect(await idsIn(lent.database)).toEqual([...ALL, 'four'].sort());
    await Promise.all([saved, closed]);
    expect(seen.most).toBe(1);
  });

  it('is lent no more where it could not be closed: it may still be open', async () => {
    const phone = await phoneWithRecords();
    const { members } = await phone.start();
    const { database } = mustBeOpen(await members.open(ANNA));
    phone.fault = failing(/^member-anna\.db: close/);
    await expect(database.close()).rejects.toThrow();
    phone.fault = () => undefined;
    expect(await members.openToSend(ANNA, 1)).toBeNull();
  });
});

describe('a member who signs in', () => {
  it('has their file at once, though it is lent: its request is told to stop', async () => {
    const phone = await phoneWithRecords();
    const { members } = await startForBela(phone);
    const { seen } = watch(phone);
    const lent = mustBeLent(await members.openToSend(ANNA, 1));
    // What the sender still writes down is finished first.
    const written = putRecord(lent.database, 'four');
    const opening = members.open(ANNA);
    expect(lent.takenBack.aborted).toBe(true);
    const { database } = mustBeOpen(await opening);
    await written;
    expect(await idsIn(database)).toEqual([...ALL, 'four'].sort());
    // Whoever had it cannot write in it any more, and closes nothing of the member's.
    await expect(putRecord(lent.database, 'five')).rejects.toThrow();
    await lent.close();
    await putRecord(database, 'six');
    expect(seen.most).toBe(1);
  });

  it('waits until the file that they have just left is closed', async () => {
    const phone = await phoneWithRecords();
    const { members } = await phone.start();
    const { seen } = watch(phone);
    const { database } = mustBeOpen(await members.open(ANNA));
    // Bela has signed in, and Anna comes back while her last household is still being written.
    const saved = putRecord(database, 'four');
    const closed = database.close();
    const again = mustBeOpen(await members.open(ANNA));
    expect(await idsIn(again.database)).toEqual([...ALL, 'four'].sort());
    await Promise.all([saved, closed]);
    expect(seen.most).toBe(1);
  });

  it('has it with all that is in it, at whichever step of the lending they come', async () => {
    const phone = await phoneWithRecords();
    for (let at = 1; ; at += 1) {
      const twin = phone.twin();
      const { index, members } = await startForBela(twin);
      const signIn: { opening?: ReturnType<MemberFiles['open']> } = {};
      let step = 0;
      let isOver = false;
      const { seen } = watch(twin, () => {
        step += 1;
        if (step === at && !isOver) signIn.opening = members.open(ANNA);
      });
      const lent = await members.openToSend(ANNA, 1);
      isOver = true;
      const cameMeanwhile = signIn.opening !== undefined;
      // Either it was given up, or the one who has it is told to stop.
      if (cameMeanwhile && lent !== null) expect(lent.takenBack.aborted).toBe(true);
      const { database } = mustBeOpen(await (signIn.opening ?? members.open(ANNA)));
      expect(await idsIn(database)).toEqual(ALL);
      expect(seen.most).toBe(1);
      expect(index.of(ANNA).files).toMatchObject([{ fileNo: 1, waiting: 3, kept: null }]);
      // As long as she is at work in it, nobody has it beside her.
      expect(await members.openToSend(ANNA, 1)).toBeNull();
      await database.close();
      if (cameMeanwhile) continue;
      expect(at).toBeGreaterThan(8);
      return;
    }
  });
});

it('does not wait for ever for a key store that never answers, and nor does the member', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
  try {
    const phone = await phoneWithRecords();
    const parts = phone.parts();
    const index = await openDeviceIndex(parts.storage, parts.files);
    const key = phone.keys.get(FIRST_KEY) ?? '';
    let isSilent = true;
    const members = createMemberFiles({
      ...{ ...parts, index },
      keys: {
        find: () => (isSilent ? new Promise(() => undefined) : Promise.resolve(key)),
        findOrMake: () => Promise.reject(new Error('Nothing is made here.')),
      },
    });
    const lending = members.openToSend(ANNA, 1);
    await jest.advanceTimersByTimeAsync(0);
    isSilent = false;
    const opening = members.open(ANNA);
    await jest.advanceTimersByTimeAsync(KEY_STORE_LIMIT_MS);
    expect(await lending).toBeNull();
    expect(await idsIn(mustBeOpen(await opening).database)).toEqual(ALL);
  } finally {
    jest.useRealTimers();
  }
});

it('knows a set-aside file by its number, and never takes it for the current one', async () => {
  const { phone, key } = await phoneWithKeptFile();
  phone.keys.set(FIRST_KEY, key);
  await mustBeOpen(await (await phone.start()).members.open(ANNA)).database.close();
  const { index, members } = await startForBela(phone);
  expect(index.of(ANNA).files.map(({ fileNo, kept }) => [fileNo, kept === null])).toEqual([
    [1, false],
    [2, true],
  ]);
  const { seen } = watch(phone);
  const current = mustBeLent(await members.openToSend(ANNA, 2));
  expect(await idsIn(current.database)).toEqual(['four']);
  await current.close();
  const kept = mustBeLent(await members.openToSend(ANNA, 1));
  expect(await idsIn(kept.database)).toEqual(ALL);
  await kept.close();
  expect(seen.steps.filter((step) => step.startsWith('open'))).toEqual([
    `open ${currentName(ANNA)}`,
    `open ${KEPT}`,
  ]);
});
