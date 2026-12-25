/** @jest-environment node */
import { nodeRandom, nodeSha256 } from '@/storage/node';
import { failing, PhoneFolder } from '@/storage/node/phone';

import { openRecordStore, type Changed, type RecordStore } from './store';
import {
  ANNA,
  fillIn,
  killedAtEachStep,
  NOW,
  openFileOn,
  openStoreOn,
  PHONE,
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
    [
      'another name of the head that stands with the household alone',
      (store, id) => store.putAnswer(id, null, 'head_name', 'Anjali'),
    ],
    ['a person more', (store, id) => store.addPerson(id)],
    ['a person less', (store, id, of) => store.removePerson(id, second(of))],
    [
      'somebody else in the place of one, with the same answers',
      (store, id, of) =>
        store.updateDraft(id, (content) => ({
          ...content,
          persons: content.persons.map((one) =>
            one.id === second(of) ? { ...one, id: '22222222-0000-4000-8000-000000000001' } : one,
          ),
        })),
    ],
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
  const { phone, store, member, recordId, rows } = await opened();
  const before = await rows();
  // It is opened anew on each phone, for a start would take it back.
  await store.discardChangeDraft(recordId);
  await member.database.close();
  const seen = new Set<number>();
  await killedAtEachStep(
    phone,
    async (on) => {
      const app = await openStoreOn(on);
      await app.store.openChangeDraft(recordId);
      return app;
    },
    (app) => app.store.eraseEmptyChange(recordId),
    async (left) => {
      const again = await openFileOn(left);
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

describe('a change that was open when the app was ended', () => {
  /** The next start of the app on the same phone, with what a fault does to it. */
  const startAgain = async ({ phone, member }: Awaited<ReturnType<typeof opened>>) => {
    await member.database.close();
    return openStoreOn(phone);
  };
  const waitsAgain = async (store: RecordStore) =>
    (await store.sending.pick(20)).map(({ recordId }) => recordId);

  it('is gone at the next start where nothing was changed, and its household is sent', async () => {
    const app = await opened();
    const before = await app.rows();
    const { store, member } = await startAgain(app);
    expect(await store.listDrafts()).toEqual([]);
    expect(await waitsAgain(store)).toEqual([app.recordId]);
    expect(await rowsIn(member, 'record')).toEqual(before.records);
    expect(await rowsIn(member, 'revision')).toEqual(before.revisions);
  });

  it('goes whole or not at all where that start is ended too, and with the next one at the latest', async () => {
    const { phone, member, recordId, rows } = await opened();
    const before = await rows();
    await member.database.close();
    const seen = new Set<number>();
    const kills = await killedAtEachStep(
      phone,
      (on) => Promise.resolve(on),
      (on) => openStoreOn(on),
      async (left) => {
        const file = await openFileOn(left);
        const drafts = await rowsIn(file, 'draft');
        seen.add(drafts.length);
        expect(drafts).toEqual(drafts.length === 0 ? [] : before.drafts);
        expect(await rowsIn(file, 'record')).toEqual(before.records);
        expect(await rowsIn(file, 'revision')).toEqual(before.revisions);
        await file.database.close();
        const { store, member: next } = await openStoreOn(left);
        expect(await store.listDrafts()).toEqual([]);
        expect(await waitsAgain(store)).toEqual([recordId]);
        await next.database.close();
      },
    );
    expect(kills).toBeGreaterThan(10);
    expect([...seen].sort()).toEqual([0, 1]);
  });

  it('is there as it was where anything was changed, and so is every form', async () => {
    const app = await opened();
    await app.store.putAnswer(app.recordId, null, 'mobile', '0123456789');
    // A form in which nothing was given yet is no change of a household.
    const { recordId: begun } = await app.store.createDraft(1, 'meeting');
    const { drafts } = await app.rows();
    const { store, member } = await startAgain(app);
    expect(await rowsIn(member, 'draft')).toEqual(drafts);
    expect((await store.listDrafts()).map(({ recordId }) => recordId)).toEqual([
      begun,
      app.recordId,
    ]);
    expect(await waitsAgain(store)).toEqual([]);
  });

  it('keeps no store from opening where it cannot be taken back, and stays', async () => {
    const app = await opened();
    app.phone.fault = failing(/DELETE FROM draft/, 13);
    const { store } = await startAgain(app);
    app.phone.fault = () => undefined;
    expect((await store.listDrafts()).map(({ recordId }) => recordId)).toEqual([app.recordId]);
    expect(await store.countWaiting()).toBe(1);
  });

  it('stays where a member signs in again: a form can stand on it', async () => {
    const { member, recordId } = await opened();
    const second = await openRecordStore({
      ...{ member, memberId: ANNA, device: PHONE, app: { build: 42, version: '0.1.0' } },
      ...{ clock: { now: () => NOW }, random: nodeRandom, sha256: nodeSha256 },
    });
    expect((await second.listDrafts()).map((draft) => draft.recordId)).toEqual([recordId]);
  });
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
