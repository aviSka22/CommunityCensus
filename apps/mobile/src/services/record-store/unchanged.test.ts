/** @jest-environment node */
import { PhoneFolder } from '@/storage/node/phone';

import type { Changed, RecordStore } from './store';
import {
  fillIn,
  killedAtEachStep,
  openStoreOn,
  PLACE,
  rowsIn,
  syntheticHouseholds,
} from './testing';
import type { Draft } from './types';

const [household] = syntheticHouseholds(1, 18);
if (household === undefined) throw new Error('No household was made.');

/** A family of several people is saved, and opened to be changed. */
async function opened() {
  const phone = new PhoneFolder();
  const { store, member } = await openStoreOn(phone);
  const { draftId, final } = await fillIn(store, household!);
  const { recordId } = await store.save(draftId, final);
  const draft = await store.openChangeDraft(recordId);
  const rows = async () => ({
    drafts: await rowsIn(member, 'draft'),
    records: await rowsIn(member, 'record'),
    revisions: await rowsIn(member, 'revision'),
  });
  return { phone, store, member, recordId, draft, rows, final };
}
const second = ({ persons }: Draft): string => persons[1]?.id ?? '';

describe('a change in which nothing was changed', () => {
  it('goes, and its household is sent again', async () => {
    const { store, recordId, rows } = await opened();
    const before = await rows();
    expect(await store.sending.pick(20)).toEqual([]);
    const told: Changed[] = [];
    store.subscribe((what) => told.push(what));
    expect(await store.eraseEmptyChange(recordId)).toBe(true);
    expect(told).toEqual(['drafts', 'saved']);
    expect(await rows()).toEqual({ ...before, drafts: [] });
    expect((await store.sending.pick(20)).map((one) => one.recordId)).toEqual([recordId]);
  });

  it('is one where every answer was given again as it stood, and a question was opened', async () => {
    const { store, recordId, draft } = await opened();
    for (const [code, answer] of Object.entries(draft.answers)) {
      await store.putAnswer(recordId, null, code, answer);
    }
    for (const { id, answers } of draft.persons) {
      for (const [code, answer] of Object.entries(answers)) {
        await store.putAnswer(recordId, id, code, answer);
      }
    }
    await store.putPlace(recordId, { ...PLACE });
    await store.putProgress(recordId, { atHome: 'yes', step: 'review' });
    // The field of an optional question was filled in, and emptied again.
    await store.putAnswer(recordId, null, 'house_name', 'x');
    await store.putAnswer(recordId, null, 'house_name', '');
    await store.putAnswer(recordId, second(draft), 'education', null);
    expect(await store.eraseEmptyChange(recordId)).toBe(true);
  });

  it('is one where the name of the head stands on the head alone, as in the form', async () => {
    const { store, recordId } = await opened();
    await store.updateDraft(recordId, ({ answers: { head_name: _name, ...answers }, persons }) => ({
      ...{ answers, persons },
    }));
    expect(await store.eraseEmptyChange(recordId)).toBe(true);
  });
});

describe('a change of a household', () => {
  type Act = (store: RecordStore, recordId: string, draft: Draft) => Promise<unknown>;
  const elsewhere = { ...PLACE, village_id: '11111111-0000-5000-8000-000000000005' };
  const ACTS: readonly (readonly [string, Act])[] = [
    ['another number', (store, id) => store.putAnswer(id, null, 'mobile', '0123456789')],
    ['no number any more', (store, id) => store.putAnswer(id, null, 'mobile', null)],
    ['a question more', (store, id) => store.putAnswer(id, null, 'house_name', 'Nele')],
    ['another age', (store, id, of) => store.putAnswer(id, second(of), 'birth', { age: 7 })],
    [
      'a date in place of an age',
      (store, id, of) => store.putAnswer(id, second(of), 'birth', { birth_date: '1990-01-01' }),
    ],
    ['another name', (store, id, of) => store.putAnswer(id, second(of), 'name', 'Anjali')],
    [
      'the name of the head',
      (store, id, of) => store.putAnswer(id, of.persons[0]?.id ?? '', 'name', 'Anjali'),
    ],
    [
      'a name with one space more',
      (store, id, of) =>
        store.putAnswer(id, second(of), 'name', `${String(of.persons[1]?.answers['name'])} `),
    ],
    ['a person more', (store, id) => store.addPerson(id)],
    ['a person less', (store, id, of) => store.removePerson(id, second(of))],
    [
      'the people in another order',
      (store, id) =>
        store.updateDraft(id, (content) => ({
          ...content,
          persons: [...content.persons].reverse(),
        })),
    ],
    ['another village', (store, id) => store.putPlace(id, elsewhere)],
    ['no village', (store, id) => store.putPlace(id, null)],
    ['met somewhere else', (store, id) => store.putProgress(id, { atHome: 'no' })],
  ];

  it.each(ACTS)('stays, whatever was changed in it: %s', async (_what, act) => {
    const { store, recordId, draft, rows } = await opened();
    await act(store, recordId, draft);
    const before = await rows();
    const told: Changed[] = [];
    store.subscribe((what) => told.push(what));
    expect(await store.eraseEmptyChange(recordId)).toBe(false);
    expect(await rows()).toEqual(before);
    expect(before.drafts).toHaveLength(1);
    expect(told).toEqual([]);
  });

  it('goes once it says again what the household says', async () => {
    const { store, recordId, draft } = await opened();
    const number = draft.answers['mobile'] ?? null;
    await store.putAnswer(recordId, null, 'mobile', '0123456789');
    expect(await store.eraseEmptyChange(recordId)).toBe(false);
    await store.putAnswer(recordId, null, 'mobile', number);
    expect(await store.eraseEmptyChange(recordId)).toBe(true);
  });

  it('is compared with the revision that it changes, and not with the first', async () => {
    const { store, recordId, final } = await opened();
    await store.putAnswer(recordId, null, 'mobile', '0123456789');
    await store.save(recordId, {
      ...final,
      answers: { ...final.answers, mobile: '0123456789' },
    });
    await store.openChangeDraft(recordId);
    expect(await store.eraseEmptyChange(recordId)).toBe(true);
  });
});

it('is no form of a household that was never saved, nor one that is not there', async () => {
  const { store, recordId, rows } = await opened();
  const { recordId: unsaved } = await store.createDraft(1, 'meeting');
  const { drafts } = await rows();
  expect(await store.eraseEmptyChange(unsaved)).toBe(false);
  expect(await store.eraseEmptyChange('none')).toBe(false);
  expect((await rows()).drafts).toEqual(drafts);
  // The second of two.
  expect(await store.eraseEmptyChange(recordId)).toBe(true);
  expect(await store.eraseEmptyChange(recordId)).toBe(false);
});

it('stays where the storage has spoilt what the household says', async () => {
  const { store, member, recordId, rows } = await opened();
  await member.database.write(async (transaction) => {
    await transaction.run('DROP TRIGGER revision_never_updated');
    await transaction.run('UPDATE revision SET bytes = ?', new TextEncoder().encode('{}'));
  });
  const before = await rows();
  await expect(store.eraseEmptyChange(recordId)).rejects.toMatchObject({
    trouble: 'storage_failed',
  });
  expect(await rows()).toEqual(before);
  // Nor is anything of it shown.
  await expect(store.readContent(recordId)).rejects.toMatchObject({ trouble: 'storage_failed' });
});

it('is there whole or not at all when the app is ended, and its household as it was', async () => {
  const { phone, member, recordId, rows } = await opened();
  const before = await rows();
  await member.database.close();
  const seen = new Set<number>();
  await killedAtEachStep(
    phone,
    openStoreOn,
    ({ store }) => store.eraseEmptyChange(recordId),
    async (left) => {
      const { member: again } = await openStoreOn(left);
      const drafts = await rowsIn(again, 'draft');
      seen.add(drafts.length);
      expect(drafts).toEqual(drafts.length === 0 ? [] : before.drafts);
      expect(await rowsIn(again, 'record')).toEqual(before.records);
      expect(await rowsIn(again, 'revision')).toEqual(before.revisions);
      await again.database.close();
    },
  );
  expect([...seen].sort()).toEqual([0, 1]);
});

describe('what a household says', () => {
  it('is read from its newest revision', async () => {
    const { store, recordId, final } = await opened();
    const mobile = '0123456789';
    expect(await store.readContent(recordId)).toMatchObject({ rev: 1, answers: final.answers });
    await store.save(recordId, { ...final, answers: { ...final.answers, mobile } });
    expect(await store.readContent(recordId)).toMatchObject({ rev: 2, answers: { mobile } });
  });

  it('is nothing for one that is not here, or that was only begun', async () => {
    const { store } = await opened();
    const { recordId } = await store.createDraft(1, 'meeting');
    expect(await store.readContent(recordId)).toBeNull();
    expect(await store.readContent('none')).toBeNull();
  });
});
