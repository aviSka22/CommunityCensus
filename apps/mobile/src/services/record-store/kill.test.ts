/** @jest-environment node */
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as wait } from 'node:timers/promises';

import { PhoneFolder } from '@/storage/node/phone';

import { openStoreOn } from './testing';

const KILLS = 200;
const AT_ONCE = 4;
/** One Save takes a few of these. */
const LONGEST_WAIT_MS = 12;

const APP = join(__dirname, '../../..');
const ARGUMENTS = [
  '--import',
  join(APP, 'src/storage/node/typescript.mjs'),
  join(__dirname, 'save-until-killed.ts'),
];

/**
 * Starts the process, kills it while it saves, and gives what it said it had saved. Null when the
 * Save that was to be stopped was over before the kill.
 */
async function killDuringSave(phone: PhoneFolder) {
  const child = spawn(
    process.execPath,
    [...ARGUMENTS, phone.folder, JSON.stringify(Object.fromEntries(phone.keys))],
    { cwd: APP, stdio: ['ignore', 'pipe', 'inherit'] },
  );
  const ended = new Promise((resolve) => child.once('close', resolve));
  const saved = new Map<string, string>();
  let saving: string | null = null;
  let isKillComing = false;
  const after = Math.floor(Math.random() * 5);
  const lines = createInterface({ input: child.stdout });
  lines.on('line', (line) => {
    const [what, id = '', hash = ''] = line.split(' ');
    if (what === 'saved') saved.set(id, hash);
    saving = what === 'saving' ? id : null;
    if (saved.size < after || saving === null || isKillComing) return;
    isKillComing = true;
    void wait(Math.random() * LONGEST_WAIT_MS).then(() => child.kill('SIGKILL'));
  });
  await ended;
  return { saved, saving: saving as string | null };
}

it(`leaves no half of a record after ${KILLS} kills during Save`, async () => {
  let kills = 0;
  let closed = 0;
  async function killAgainAndAgain(): Promise<void> {
    const phone = new PhoneFolder();
    // Makes the member's file and its key, which every process is then given.
    await (await openStoreOn(phone)).member.database.close();
    const promised = new Map<string, string>();
    while (kills < KILLS) {
      const { saved, saving } = await killDuringSave(phone);
      saved.forEach((hash, id) => promised.set(id, hash));
      const { store, member } = await openStoreOn(phone);
      const records = await store.listRecords();
      const isThere = new Set(records.map(({ id }) => id));
      const drafts = await store.listDrafts();
      const { looked, wrong } = await store.verifyAllHashes();
      // Every record has its revision, no draft stands beside its record, and every hash is right.
      expect({ looked, wrong }).toEqual({ looked: records.length, wrong: [] });
      expect(drafts.filter(({ recordId }) => isThere.has(recordId))).toEqual([]);
      for (const { id } of records) {
        const revision = await store.readRevision(id, 1);
        expect(revision?.hash).toBe(promised.get(id) ?? revision?.hash);
      }
      // What was said to be saved is there, whatever came after.
      expect([...promised.keys()].filter((id) => !isThere.has(id))).toEqual([]);
      if (saving !== null) {
        kills += 1;
        if (isThere.has(saving)) closed += 1;
        else expect(drafts.map(({ recordId }) => recordId)).toContain(saving);
      }
      const references = records.map(({ reference }) => reference);
      expect(new Set(references).size).toBe(references.length);
      await member.database.close();
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, killAgainAndAgain));
  expect(kills).toBeGreaterThanOrEqual(KILLS);
  // The kills fell on both sides of the commit.
  expect(closed).toBeGreaterThan(0);
  expect(closed).toBeLessThan(kills);
  // eslint-disable-next-line no-console -- the measured value of the criterion
  console.info(
    `${kills} kills during Save: ${closed} records saved, ${kills - closed} drafts kept`,
  );
}, 180_000);
