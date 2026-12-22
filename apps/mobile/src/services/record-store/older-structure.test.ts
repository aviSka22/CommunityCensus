/** @jest-environment node */
import { currentName } from '@/storage/member-files';
import { STEPS } from '@/storage/migrations/steps';
import { failing, mustBeOpen, PhoneFolder } from '@/storage/node/phone';

import { ANNA, fillIn, openStoreOn, syntheticHouseholds } from './testing';

const FILE = currentName(ANNA);
/** What the first phones have: no table of attempts. */
const FIRST = STEPS.slice(0, 1);
const households = syntheticHouseholds(20, 9);

/** A phone on which 20 households were saved by an app that knew only structure 1. */
async function phoneOnOne() {
  const phone = new PhoneFolder();
  const { member, store } = await openStoreOn(phone, ANNA, FIRST);
  expect(member.structure).toBe(1);
  for (const household of households) {
    const { draftId, final } = await fillIn(store, household);
    await store.save(draftId, final);
  }
  const bytes = await member.database.all('SELECT record_id, rev, hex(bytes), hash FROM revision');
  await member.database.close();
  return { phone, bytes };
}

describe('20 households that were saved on structure 1', () => {
  it('are on structure 2 with every hash verified, byte for byte as they were', async () => {
    const { phone, bytes } = await phoneOnOne();
    const { member, store } = await openStoreOn(phone);
    expect(member.structure).toBe(2);
    expect(await store.verifyAllHashes()).toEqual({ looked: 20, wrong: [] });
    expect(
      await member.database.all('SELECT record_id, rev, hex(bytes), hash FROM revision'),
    ).toEqual(bytes);
    expect(await store.countWaiting()).toBe(20);
    expect(await member.database.all('SELECT * FROM sync_attempt')).toEqual([]);
    expect(Object.keys(phone.look()).filter((name) => name.includes('pre-v'))).toEqual([]);
  });

  it.each([
    ['the table cannot be made', failing(/CREATE TABLE sync_attempt/)],
    ['the change is not committed', failing(new RegExp(`^${FILE}: COMMIT`), 13)],
    ['a hash cannot be verified', failing(/FROM revision\s+WHERE rowid/, 11)],
  ])('are in the same file as before when %s, and collection goes on', async (_what, fault) => {
    const { phone } = await phoneOnOne();
    const { [FILE]: before } = phone.look();
    phone.fault = fault;
    const { members } = await phone.start();
    const { database, structure } = mustBeOpen(await members.open(ANNA));
    phone.fault = () => undefined;
    expect(structure).toBe(1);
    await database.close();
    expect(phone.look()[FILE]).toBe(before);
    expect(Object.keys(phone.look()).filter((name) => name.includes('pre-v'))).toEqual([]);

    phone.fault = failing(/CREATE TABLE sync_attempt/);
    const { member, store } = await openStoreOn(phone);
    phone.fault = () => undefined;
    expect(member.structure).toBe(1);
    const [one] = syntheticHouseholds(1, 10);
    if (one === undefined) throw new Error('No household was made.');
    const { draftId, final } = await fillIn(store, one);
    await store.save(draftId, final);
    await member.database.close();
    // The next start tries again.
    const later = await openStoreOn(phone);
    expect(later.member.structure).toBe(2);
    expect(await later.store.verifyAllHashes()).toEqual({ looked: 21, wrong: [] });
  });
});
