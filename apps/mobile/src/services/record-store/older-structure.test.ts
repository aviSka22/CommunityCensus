/** @jest-environment node */
import { currentName } from '@/storage/member-files';
import { STEPS, STRUCTURE_VERSION } from '@/storage/migrations/steps';
import { failing, mustBeOpen, PhoneFolder } from '@/storage/node/phone';

import { ANNA, fillIn, finalOf, openStoreOn, syntheticHouseholds } from './testing';

const FILE = currentName(ANNA);
const households = syntheticHouseholds(20, 9);
const copiesOn = (phone: PhoneFolder) =>
  Object.keys(phone.look()).filter((name) => name.includes('pre-v'));

/** What the apps before had, and the statement that would bring their files one structure on. */
const OLDER = [
  { from: 1, next: /CREATE TABLE sync_attempt/ },
  { from: 2, next: /CREATE TABLE form_definition/ },
  { from: 3, next: /ALTER TABLE draft/ },
  { from: 4, next: /CREATE TABLE place_recent/ },
  { from: 5, next: /CREATE TABLE location_rule/ },
  { from: 6, next: /CREATE TABLE phone_event_out/ },
];

it('is asked of every structure before this one', () => {
  expect(OLDER.map(({ from }) => from + 1)).toEqual(STEPS.slice(1).map(({ to }) => to));
});

describe.each(OLDER)('20 households that were saved on structure $from', ({ from, next }) => {
  /** A phone whose app knew no later structure. */
  async function phoneBefore() {
    const phone = new PhoneFolder();
    const { member, store } = await openStoreOn(phone, ANNA, STEPS.slice(0, from));
    expect(member.structure).toBe(from);
    for (const household of households) {
      const { draftId, final } = await fillIn(store, household);
      await store.save(draftId, final);
    }
    const bytes = await member.database.all(
      'SELECT record_id, rev, hex(bytes), hash FROM revision',
    );
    await member.database.close();
    return { phone, bytes };
  }

  it('are on this structure with every hash verified, byte for byte as they were', async () => {
    const { phone, bytes } = await phoneBefore();
    const { member, store } = await openStoreOn(phone);
    expect(member.structure).toBe(STRUCTURE_VERSION);
    expect(await store.verifyAllHashes()).toEqual({ looked: 20, wrong: [] });
    expect(
      await member.database.all('SELECT record_id, rev, hex(bytes), hash FROM revision'),
    ).toEqual(bytes);
    expect(await store.countWaiting()).toBe(20);
    expect(await member.database.all('SELECT * FROM sync_attempt')).toEqual([]);
    expect(await member.database.all('SELECT * FROM form_definition')).toEqual([]);
    expect(copiesOn(phone)).toEqual([]);
  });

  it.each([
    ['the table cannot be made', failing(next)],
    ['the change is not committed', failing(new RegExp(`^${FILE}: COMMIT`), 13)],
    ['a hash cannot be verified', failing(/FROM revision\s+WHERE rowid/, 11)],
  ])('are in the same file as before when %s, and collection goes on', async (_what, fault) => {
    const { phone } = await phoneBefore();
    const { [FILE]: before } = phone.look();
    phone.fault = fault;
    const { members } = await phone.start();
    const { database, structure } = mustBeOpen(await members.open(ANNA));
    phone.fault = () => undefined;
    expect(structure).toBe(from);
    await database.close();
    expect(phone.look()[FILE]).toBe(before);
    expect(copiesOn(phone)).toEqual([]);

    phone.fault = failing(next);
    const { member, store } = await openStoreOn(phone);
    phone.fault = () => undefined;
    expect(member.structure).toBe(from);
    const [one] = syntheticHouseholds(1, 10);
    if (one === undefined) throw new Error('No household was made.');
    const { draftId, final } = await fillIn(store, one);
    await store.save(draftId, final);
    await member.database.close();
    // The next start tries again.
    const later = await openStoreOn(phone);
    expect(later.member.structure).toBe(STRUCTURE_VERSION);
    expect(await later.store.verifyAllHashes()).toEqual({ looked: 21, wrong: [] });
  });

  it('can be changed there too, and the change given up or saved', async () => {
    const { phone } = await phoneBefore();
    phone.fault = failing(next);
    const { member, store } = await openStoreOn(phone);
    phone.fault = () => undefined;
    expect(member.structure).toBe(from);
    const [first, second] = await store.listRecords();
    if (first === undefined || second === undefined) throw new Error('Two are needed.');
    await store.openChangeDraft(first.id);
    await store.discardChangeDraft(first.id);
    const { answers, persons } = await store.openChangeDraft(second.id);
    const said = Object.fromEntries(persons.map((person) => [person.id, person.answers]));
    const saved = await store.save(second.id, finalOf({ ...answers, head_name: 'another' }, said));
    expect(saved).toMatchObject({ rev: 2, reference: second.reference });
    expect(await store.listDrafts()).toEqual([]);
    await member.database.close();

    const later = await openStoreOn(phone);
    expect(later.member.structure).toBe(STRUCTURE_VERSION);
    expect(await later.store.verifyAllHashes()).toEqual({ looked: 21, wrong: [] });
    expect((await later.store.listRecords()).map(({ latestRev }) => latestRev)).toEqual(
      households.map((_, at) => (at === 1 ? 2 : 1)),
    );
  });
});
