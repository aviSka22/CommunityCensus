/** @jest-environment node */
import { PhoneFolder } from '@/storage/node/phone';

import type { RecordStore } from './store';
import {
  fillIn,
  foundIn,
  openStoreOn,
  PLACE,
  rowsIn,
  saveOne,
  syntheticHouseholds,
} from './testing';
import { RecordStoreError } from './trouble';
import type { FinalAnswers, Saved, VerifiedReceipt } from './types';

const [household, another, third] = syntheticHouseholds(3, 13);
if (household === undefined || another === undefined || third === undefined) {
  throw new Error('No households were made.');
}
const { village_id: VILLAGE } = PLACE;

/** The family that is to go, what it would be saved as, and a household that waits to be sent. */
interface Here {
  readonly draftId: string;
  readonly final: FinalAnswers;
  readonly saved: Saved;
}
type Act = (store: RecordStore, here: Here) => Promise<unknown>;

const WAYS: readonly (readonly [string, Act, number])[] = [
  ['a decline', (store, { draftId }) => store.decline(draftId, VILLAGE), 1],
  ['a discard', (store, { draftId }) => store.discardDraft(draftId), 0],
];

/** What can be under way while a member takes a family off the phone. */
const MEANWHILE: Readonly<Record<string, Act>> = {
  'the last answer': (store, { draftId }) =>
    store.putAnswer(draftId, null, 'head_name', 'ಕೊನೆಯ ಹೆಸರು'),
  'a step to the next page': (store, { draftId }) =>
    store.putProgress(draftId, { step: 'members', atHome: 'yes' }),
  'one more person': (store, { draftId }) => store.addPerson(draftId),
  'another form that is begun': (store) => store.createDraft(1, 'meeting'),
  'a receipt': async (store, { saved: { recordId, rev, hash } }) => {
    await store.sending.pick(20);
    const receipt = {
      ...{ record_id: recordId, rev, payload_hash: hash, ledger_no: 1042, ledger_epoch: 1 },
      ...{
        server_time: '2027-03-08T06:12:49.120000Z',
        key_id: '21fe31dfa154a261',
        signature: 'c2',
      },
    } as VerifiedReceipt;
    await store.sending.keep(receipt, { to: 'received', answer: 'received', holdReason: null });
  },
  'a request that failed': (store, { saved: { recordId } }) =>
    store.sending.noteFailure([recordId], { code: 'busy', countsAgainstIt: true }),
};

async function phoneOfThree() {
  const phone = new PhoneFolder();
  const { store, member } = await openStoreOn(phone);
  const saved = await saveOne(store, another!);
  await fillIn(store, third!);
  const [kept] = await rowsIn(member, 'draft');
  const { draftId, final } = await fillIn(store, household!);
  const names = household!.members.map(({ name_kn: name }) => name);
  const others = JSON.stringify([another, third]);
  const words = [draftId, ...names, 'ಕೊನೆಯ ಹೆಸರು'].filter((word) => !others.includes(word));
  /** The other family's form, the household that was saved, and how many are counted. */
  const everythingElse = async () => ({
    kept: (await rowsIn(member, 'draft')).filter((row) => row['record_id'] === kept?.['record_id']),
    bytes: (await store.readRevision(saved.recordId, 1))?.bytes,
    hashes: await store.verifyAllHashes(),
    tally: await store.declinedTally(),
  });
  const before = { kept: [kept], bytes: saved.bytes, hashes: { looked: 1, wrong: [] } };
  return { phone, store, member, here: { draftId, final, saved }, words, before, everythingElse };
}

/** Both are asked for in the same moment, in this order. Gives what each came to. */
const atOnce = async (...acts: readonly (() => Promise<unknown>)[]): Promise<string[]> =>
  (await Promise.allSettled(acts.map((act) => act()))).map((ended) => {
    if (ended.status === 'fulfilled') return 'done';
    return ended.reason instanceof RecordStoreError ? ended.reason.trouble : String(ended.reason);
  });

describe.each(WAYS)('%s', (_name, take, counts) => {
  const tally = counts === 0 ? [] : [{ villageId: VILLAGE, count: counts }];

  it.each(Object.entries(MEANWHILE))(
    'takes the whole family and nothing else, at the same moment as %s',
    async (_what, act) => {
      for (const isLast of [true, false]) {
        const { phone, store, here, words, before, everythingElse } = await phoneOfThree();
        const [taking, other] = [() => take(store, here), () => act(store, here)];
        const [first, second] = await atOnce(...(isLast ? [other, taking] : [taking, other]));
        expect(isLast ? second : first).toBe('done');
        // What came too late is told, and brings nothing back.
        expect(['done', 'not_there']).toContain(isLast ? first : second);
        expect(await store.getDraft(here.draftId)).toBeNull();
        expect(foundIn(phone, words)).toEqual([]);
        expect(await everythingElse()).toEqual({ ...before, tally });
      }
    },
  );

  it('or a Save, whichever was first: the household is saved whole, or nothing of it is there', async () => {
    const saving = await phoneOfThree();
    const { draftId, final } = saving.here;
    const save = () => saving.store.save(draftId, final);
    expect(await atOnce(save, () => take(saving.store, saving.here))).toEqual([
      'done',
      'has_saved_revision',
    ]);
    expect(await saving.store.getRecord(draftId)).toMatchObject({ state: 'saved', latestRev: 1 });
    expect(await saving.everythingElse()).toEqual({
      ...saving.before,
      hashes: { looked: 2, wrong: [] },
      tally: [],
    });

    const taking = await phoneOfThree();
    const { store, here } = taking;
    const saveIt = () => store.save(here.draftId, here.final);
    expect(await atOnce(() => take(store, here), saveIt)).toEqual(['done', 'not_there']);
    expect(await store.getRecord(here.draftId)).toBeNull();
    expect(foundIn(taking.phone, taking.words)).toEqual([]);
    expect(await taking.everythingElse()).toEqual({ ...taking.before, tally });
  });
});

it('a form that was only begun goes, or takes its first answer, whichever was first', async () => {
  const { store } = await openStoreOn(new PhoneFolder());
  for (const isLast of [true, false]) {
    const { recordId } = await store.createDraft(1, 'meeting');
    const answer = () => store.putProgress(recordId, { atHome: 'yes' });
    const erase = () => store.eraseEmptyDraft(recordId);
    const ended = await atOnce(...(isLast ? [answer, erase] : [erase, answer]));
    expect(ended).toEqual(isLast ? ['done', 'done'] : ['done', 'not_there']);
    expect((await store.getDraft(recordId))?.atHome).toBe(isLast ? 'yes' : undefined);
  }
});
