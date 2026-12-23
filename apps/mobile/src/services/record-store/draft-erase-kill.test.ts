/** @jest-environment node */
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as wait } from 'node:timers/promises';

import { PhoneFolder } from '@/storage/node/phone';

import { foundIn, openStoreOn, PLACE, rowsIn } from './testing';

const KILLS = 60;
const AT_ONCE = 4;
/** To take a form away takes about as long. */
const LONGEST_WAIT_MS = 5;

const APP = join(__dirname, '../../..');
const ARGUMENTS = [
  // Node says of each start that it had to find out for itself that the file is a module.
  '--disable-warning=MODULE_TYPELESS_PACKAGE_JSON',
  '--import',
  join(APP, 'src/storage/node/typescript.mjs'),
  join(__dirname, 'erase-until-killed.ts'),
];

/** Kills the process while it takes a form away. Gives every form that it took or was taking. */
async function killWhileErasing(phone: PhoneFolder) {
  const child = spawn(
    process.execPath,
    [...ARGUMENTS, phone.folder, JSON.stringify(Object.fromEntries(phone.keys))],
    { cwd: APP, stdio: ['ignore', 'pipe', 'inherit'] },
  );
  const ended = new Promise((resolve) => child.once('close', (_code, signal) => resolve(signal)));
  const taken: { readonly way: string; readonly id: string }[] = [];
  let underWay: string | null = null;
  let isKillComing = false;
  const after = Math.floor(Math.random() * 9);
  createInterface({ input: child.stdout }).on('line', (line) => {
    const [way = '', id = ''] = line.split(' ');
    underWay = way === 'done' ? null : id;
    if (underWay !== null) taken.push({ way, id });
    if (taken.length <= after || underWay === null || isKillComing) return;
    isKillComing = true;
    void wait(Math.random() * LONGEST_WAIT_MS).then(() => child.kill('SIGKILL'));
  });
  // It never ends by a fault of its own.
  expect(await ended).toBe('SIGKILL');
  return { taken, underWay: underWay as string | null };
}

/** Three families whose forms stay open, and each is longer than the one before. */
async function phoneOfThree(): Promise<PhoneFolder> {
  const phone = new PhoneFolder();
  const { store, member } = await openStoreOn(phone);
  for (const length of [200, 900, 1800]) {
    const { recordId } = await store.createDraft(1, 'meeting');
    await store.putAnswer(recordId, null, 'head_name', 'x'.repeat(length));
  }
  await member.database.close();
  return phone;
}

it(`takes a form away whole or not at all in ${KILLS} kills, and no other with it`, async () => {
  const counted = { kills: 0, gone: 0, stayed: 0, taken: 0 };
  async function killAgainAndAgain(): Promise<void> {
    const phone = await phoneOfThree();
    let declined = 0;
    let before = await openStoreOn(phone).then(({ member }) => rowsIn(member, 'draft'));
    while (counted.kills < KILLS) {
      const { taken, underWay } = await killWhileErasing(phone);
      const { store, member } = await openStoreOn(phone);
      const drafts = await rowsIn(member, 'draft');
      const stands = new Set(drafts.map((row) => row['record_id']));
      // All that stood there before stands there as it did.
      expect(drafts.slice(0, before.length)).toEqual(before);
      // Who was taken is gone, and only the last one can still be there. Then it is whole.
      const left = taken.filter(({ id }) => stands.has(id));
      expect(left.map(({ id }) => id)).toEqual(left.length === 0 ? [] : [underWay]);
      for (const { id, way } of left) {
        const parts = [6, 4, 5].map((many, at) => [`question_${at}`, id.repeat(many * 4)] as const);
        const said = way === 'empty' ? {} : Object.fromEntries(parts);
        expect((await store.getDraft(id))?.answers).toEqual(said);
      }
      // As many are counted as declined and are gone.
      const gone = taken.filter(({ id }) => !stands.has(id));
      declined += gone.filter(({ way }) => way === 'decline').length;
      const tally = await store.declinedTally();
      expect(tally).toEqual(
        declined === 0 ? [] : [{ villageId: PLACE.village_id, count: declined }],
      );
      expect(
        foundIn(
          phone,
          gone.map(({ id }) => id),
        ),
      ).toEqual([]);
      counted.taken += gone.length;
      if (underWay !== null) {
        counted.kills += 1;
        if (left.length === 0) counted.gone += 1;
        else counted.stayed += 1;
      }
      before = drafts;
      await member.database.close();
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, killAgainAndAgain));
  // The kills fell on both sides of the commit.
  expect(counted.gone).toBeGreaterThan(0);
  expect(counted.stayed).toBeGreaterThan(0);
  // eslint-disable-next-line no-console -- the measured value of the criterion
  console.info(JSON.stringify(counted));
}, 180_000);
