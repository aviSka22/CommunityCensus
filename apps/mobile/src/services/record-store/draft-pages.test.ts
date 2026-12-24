/** @jest-environment node */
import { currentName } from '@/storage/member-files';
import { PhoneFolder } from '@/storage/node/phone';

import type { RecordStore } from './store';
import { ANNA, foundIn, killedAtEachStep, openStoreOn, PLACE, saveAny } from './testing';
import { RecordStoreError } from './trouble';

/**
 * Four forms are open, and each becomes longer and shorter while its family answers: which form,
 * and the bytes of its text, where 0 begins it. SQLite then moves whole drafts to other pages of
 * the file. It leaves the copy that stood on the old page, and only another draft would cover it.
 */
const ACTS = [
  ['a', 0],
  ['b', 0],
  ['a', 930],
  ['goes', 0],
  ['b', 620],
  ['d', 0],
  ['d', 1220],
  ['b', 180],
  ['goes', 760],
  ['a', 1300],
] as const;
/** So much longer is each text. Every one of these leaves such a copy, whole. */
const LONGER = [-32, -16, 0, 16, 32];
/** A change holds the whole household besides. With so much less text the same happens to it. */
const LESS_IN_A_CHANGE = 80;

const COMMIT = `${currentName(ANNA)}: COMMIT`;

/** Every row, and where it stands in the table. */
async function draftsOn(phone: PhoneFolder) {
  const { member } = await openStoreOn(phone);
  return member.database.all<{ record_id: string }>(
    'SELECT rowid AS row_no, * FROM draft ORDER BY rowid',
  );
}

/** How the form that goes began: as that of a new family, or as the change of a saved household. */
type Begins = (store: RecordStore) => Promise<string>;
const asNew: Begins = async (store) => (await store.createDraft(1, 'meeting')).recordId;
const asChange: Begins = async (store) => {
  const { recordId } = await saveAny(store);
  await store.openChangeDraft(recordId);
  return recordId;
};

async function phoneOfFour(longer: number, begins = asNew) {
  const phone = new PhoneFolder();
  const opened = await openStoreOn(phone);
  const { store } = opened;
  const forms = new Map<string, { readonly id: string; readonly words: string[] }>();
  const more = begins === asChange ? longer - LESS_IN_A_CHANGE : longer;
  let count = 0;
  for (const [name, bytes] of ACTS) {
    if (bytes === 0) {
      forms.set(name, { id: await (name === 'goes' ? begins : asNew)(store), words: [] });
      continue;
    }
    const { id, words } = forms.get(name)!;
    // Every 16 bytes are a word that stands nowhere else.
    const text = Array.from(
      { length: Math.round((bytes + more) / 16) },
      () => `<${String((count += 1)).padStart(14, '0')}>`,
    );
    words.push(...text);
    await store.putAnswer(id, null, 'head_name', text.join(''));
  }
  const { id, words } = forms.get('goes')!;
  const others = (await draftsOn(phone.twin())).filter(({ record_id: other }) => other !== id);
  expect(others).toHaveLength(3);
  return { ...opened, phone, id, words, others };
}

/** Every way in which a family is taken off the phone, and in which a change of one is given up. */
const WAYS = [
  ['a decline', asNew, (store: RecordStore, id: string) => store.decline(id, PLACE.village_id)],
  ['a discard', asNew, (store: RecordStore, id: string) => store.discardDraft(id)],
  [
    'the discard of a change',
    asChange,
    (store: RecordStore, id: string) => store.discardChangeDraft(id),
  ],
] as const;

describe.each(WAYS)('%s, while other forms are open', (_name, begins, take) => {
  it('leaves no word of the family on any page of the file, and the others as they were', async () => {
    const left: Record<string, number> = {};
    for (const longer of LONGER) {
      const { phone, store, id, words, others } = await phoneOfFour(longer, begins);
      await take(store, id);
      // The saved household itself stays, and its ID with it.
      left[longer] = foundIn(phone, begins === asChange ? words : [id, ...words]).length;
      expect(await draftsOn(phone.twin())).toEqual(others);
    }
    expect(left).toEqual(Object.fromEntries(LONGER.map((longer) => [longer, 0])));
  });

  it('takes no other form with it, wherever the app is ended', async () => {
    const { phone, id, words, others } = await phoneOfFour(0, begins);
    const gone: boolean[] = [];
    await killedAtEachStep(
      phone,
      openStoreOn,
      ({ store }) => take(store, id),
      async (one, done) => {
        const drafts = await draftsOn(one);
        expect(drafts.filter(({ record_id: other }) => other !== id)).toEqual(others);
        const isGone = done.includes(COMMIT);
        expect(drafts).toHaveLength(isGone ? 3 : 4);
        expect(foundIn(one, words)).toHaveLength(isGone ? 0 : words.length);
        gone.push(isGone);
      },
    );
    // Before and after the commit.
    expect(new Set(gone)).toEqual(new Set([false, true]));
  });

  it('takes nobody where another form would not stand there as it did', async () => {
    const { phone, store, member, id } = await phoneOfFour(0, begins);
    // No storage is known to do so: what is put back into it becomes something else.
    await member.database.write((transaction) =>
      transaction.run(
        `CREATE TRIGGER becomes_another AFTER INSERT ON draft
         BEGIN UPDATE draft SET step = 'another' WHERE record_id = NEW.record_id; END`,
      ),
    );
    const before = await draftsOn(phone.twin());
    await expect(take(store, id)).rejects.toEqual(new RecordStoreError('storage_failed'));
    expect(await draftsOn(phone.twin())).toEqual(before);
    expect(await store.declinedTally()).toEqual([]);
  });
});

it.each([
  ['a new family', asNew],
  ['a saved household', asChange],
] as const)(
  'what is tested here happens: the statement that removes one draft leaves its copy (%s)',
  async (_whose, begins) => {
    for (const longer of LONGER) {
      const { phone, member, id, words } = await phoneOfFour(longer, begins);
      await member.database.write((transaction) =>
        transaction.run('DELETE FROM draft WHERE record_id = ?', id),
      );
      await member.database.emptyLog();
      expect([longer, foundIn(phone, words).length]).toEqual([longer, words.length]);
    }
  },
);
