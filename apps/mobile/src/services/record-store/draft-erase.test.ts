/** @jest-environment node */
import { currentName, type OpenMember } from '@/storage/member-files';
import { failing, PhoneFolder } from '@/storage/node/phone';

import type { RecordStore } from './store';
import {
  ANNA,
  fillIn,
  foundIn,
  killedAtEachStep,
  openStoreOn,
  PLACE,
  rowsIn,
  rowsOf,
  saveOne,
  syntheticHouseholds,
} from './testing';
import { RecordStoreError } from './trouble';

const [household, another, third] = syntheticHouseholds(3, 13);
if (household === undefined || another === undefined || third === undefined) {
  throw new Error('No households were made.');
}
const { village_id: VILLAGE } = PLACE;
const COMMIT = `${currentName(ANNA)}: COMMIT`;
const EMPTIES_LOG = /wal_checkpoint/;

/** The two ways in which a member takes a family off the phone, and whether one counts it. */
const WAYS = [
  ['a decline', (store: RecordStore, id: string) => store.decline(id, VILLAGE), 1],
  ['a discard', (store: RecordStore, id: string) => store.discardDraft(id), 0],
] as const;

/** Everything but the draft that goes, as it stands on the storage. */
async function restOf(member: OpenMember, draftId: string) {
  const drafts = await rowsIn(member, 'draft');
  return {
    ...(await rowsOf(member)),
    drafts: drafts.filter(({ record_id: id }) => id !== draftId),
  };
}

/** A saved household, another form half-way, and the family that is to leave nothing. */
async function phoneOfThree() {
  const phone = new PhoneFolder();
  const opened = await openStoreOn(phone);
  const { store, member } = opened;
  const { recordId: savedId } = await saveOne(store, another!);
  await fillIn(store, third!);
  const { draftId } = await fillIn(store, household!);
  // What was typed first stands in the log long after it was typed over.
  await store.putAnswer(draftId, null, 'head_name', 'ತಪ್ಪಾದ ಹೆಸರು');
  await store.putProgress(draftId, { atHome: 'yes', consentAt: '2027-03-08T05:40:12Z' });
  const at = '2027-03-08T05:46:03Z';
  const reading = { lat_ud: 10_000_001, lon_ud: 70_000_001, accuracy_m: 34, at };
  await store.putLocation(draftId, { rule: 'try', reading, state: 'trying' });
  const draft = await store.getDraft(draftId);
  const rest = await restOf(member, draftId);
  const said = JSON.stringify(rest);
  const words = [
    draftId,
    household!.mobile,
    'ತಪ್ಪಾದ ಹೆಸರು',
    ...['10000001', '70000001'],
    ...household!.members.map(({ name_kn: name }) => name),
    ...(draft?.persons ?? []).map(({ id }) => id),
  ].filter((word) => !said.includes(word));
  expect(words.length).toBeGreaterThan(8);
  return { ...opened, phone, savedId, draftId, draft, rest, words };
}

/** As a later build opens a saved household to be changed. Here nothing stands in it yet. */
const beginChange = ({ database }: OpenMember, id: string) =>
  database.write((transaction) =>
    transaction.run(
      `INSERT INTO draft (record_id, base_rev, form_version, step, answers, created_at, updated_at)
       VALUES (?, 1, 1, 'review', '{"answers":{},"persons":[],"atHome":null}', 't', 't')`,
      id,
    ),
  );

describe.each(WAYS)('%s', (_name, take, counts) => {
  const tally = counts === 0 ? [] : [{ villageId: VILLAGE, count: counts }];

  it('leaves no word of the family in any file, and everything else as it was', async () => {
    const { phone, store, member, draftId, rest, words } = await phoneOfThree();
    expect(foundIn(phone, words)).toEqual(words);
    const told: string[] = [];
    store.subscribe((what) => told.push(what));
    await take(store, draftId);
    expect(foundIn(phone, words)).toEqual([]);
    expect(await store.getDraft(draftId)).toBeNull();
    expect(await restOf(member, draftId)).toEqual(rest);
    expect(await store.declinedTally()).toEqual(tally);
    expect(told).toEqual(['drafts']);
  });

  it('leaves no word also where whoever is told of it fails', async () => {
    const { phone, store, draftId, words } = await phoneOfThree();
    store.subscribe(() => {
      expect(foundIn(phone, words)).toEqual([]);
      throw new Error('a screen that fails');
    });
    await expect(take(store, draftId)).rejects.toThrow('a screen that fails');
    expect(foundIn(phone, words)).toEqual([]);
  });

  it('is done once, however often it is asked for, and an ID that names nothing is nobody', async () => {
    const { store, member, draftId, rest } = await phoneOfThree();
    await Promise.all([take(store, draftId), take(store, draftId)]);
    await take(store, draftId);
    await take(store, 'none');
    expect(await store.declinedTally()).toEqual(tally);
    expect(await restOf(member, draftId)).toEqual(rest);
  });

  it('is refused for a household that was saved, and for a change of it', async () => {
    const { store, member, savedId } = await phoneOfThree();
    const refused = new RecordStoreError('has_saved_revision');
    const everything = async () => [await restOf(member, ''), await store.declinedTally()];
    const before = await everything();
    await expect(take(store, savedId)).rejects.toEqual(refused);
    expect(await everything()).toEqual(before);
    await beginChange(member, savedId);
    await beginChange(member, 'c0c0c0c0-0000-4000-8000-000000000001');
    const changing = await everything();
    for (const id of [savedId, 'c0c0c0c0-0000-4000-8000-000000000001']) {
      await expect(take(store, id)).rejects.toEqual(refused);
    }
    expect(await everything()).toEqual(changing);
  });

  it('is done whole or not at all wherever the app is ended, and no word outlives the next start', async () => {
    const { phone, draftId, draft, rest, words } = await phoneOfThree();
    let gone = 0;
    const kills = await killedAtEachStep(
      phone,
      openStoreOn,
      ({ store }) => take(store, draftId),
      async (one, done) => {
        const { store, member } = await openStoreOn(one);
        const isGone = done.includes(COMMIT);
        expect(await store.getDraft(draftId)).toEqual(isGone ? null : draft);
        expect(await store.declinedTally()).toEqual(isGone ? tally : []);
        expect(await restOf(member, draftId)).toEqual(rest);
        expect(foundIn(one, words)).toEqual(isGone ? [] : words);
        if (isGone) gone += 1;
      },
    );
    // Killed before the log was emptied, and not killed at all.
    expect(gone).toBe(2);
    expect(kills).toBeGreaterThan(5);
  });

  it.each([
    ['fails', 10, 'storage_failed'],
    ['is full', 13, 'storage_full'],
  ])(
    'is done whole or not at all when the storage %s at any step',
    async (_what, code, trouble) => {
      const { phone, draftId, draft, rest, words } = await phoneOfThree();
      let failed = 0;
      for (let at = 0; ; at += 1) {
        const one = phone.twin();
        const { store, member } = await openStoreOn(one);
        const steps: string[] = [];
        one.fault = (step) => {
          steps.push(step);
          if (steps.length === at + 1) failing(/^/, code)(step);
        };
        const ended = await take(store, draftId).then(
          () => 'done',
          (error: unknown) => (error instanceof RecordStoreError ? error.trouble : String(error)),
        );
        one.fault = () => undefined;
        if (steps.length <= at) break;
        failed += 1;
        const failedAt = steps[at] ?? '';
        const isGone = EMPTIES_LOG.test(failedAt);
        expect([failedAt, ended]).toEqual([failedAt, isGone ? 'done' : trouble]);
        expect(await store.getDraft(draftId)).toEqual(isGone ? null : draft);
        expect(await store.declinedTally()).toEqual(isGone ? tally : []);
        expect(await restOf(member, draftId)).toEqual(rest);
        if (isGone) {
          // The next start does what could not be done.
          expect(foundIn(one, words)).not.toEqual([]);
          await openStoreOn(one);
          expect(foundIn(one, words)).toEqual([]);
        }
      }
      expect(failed).toBeGreaterThan(5);
    },
  );
});

it('who declined is counted by village, with the day alone', async () => {
  const phone = new PhoneFolder();
  const { store, member } = await openStoreOn(phone);
  for (const village of [VILLAGE, 'v2', VILLAGE]) {
    // The village that the member confirms counts, and not the one that the form began with.
    const { draftId } = await fillIn(store, household);
    await store.decline(draftId, village);
  }
  const counted = [
    { village_id: VILLAGE, count: 2, changed_at: '2027-03-08' },
    { village_id: 'v2', count: 1, changed_at: '2027-03-08' },
  ];
  expect(await rowsIn(member, 'declined_tally')).toEqual(counted);
  const { store: later } = await openStoreOn(phone);
  expect(await later.declinedTally()).toEqual(
    counted.map(({ village_id: villageId, count }) => ({ villageId, count })),
  );
});

it('a form that nothing was given in goes whole or stays whole wherever the app is ended', async () => {
  const phone = new PhoneFolder();
  const { store } = await openStoreOn(phone);
  const { draftId: other } = await fillIn(store, household);
  const { recordId } = await store.createDraft(1, 'meeting');
  const both = await store.listDrafts();
  const kills = await killedAtEachStep(
    phone,
    openStoreOn,
    (one) => one.store.eraseEmptyDraft(recordId),
    async (one, done) => {
      const drafts = await (await openStoreOn(one)).store.listDrafts();
      const left = both.filter(({ recordId: id }) => id === other || !done.includes(COMMIT));
      expect(drafts).toEqual(left);
    },
  );
  expect(kills).toBeGreaterThan(4);
});

it('the change of a saved household is no empty form, even while nothing stands in it', async () => {
  const { store, member, savedId } = await phoneOfThree();
  await beginChange(member, savedId);
  const before = await restOf(member, '');
  expect(await store.eraseEmptyDraft(savedId)).toBe(false);
  expect(await restOf(member, '')).toEqual(before);
});
