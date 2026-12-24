/** @jest-environment node */
import { STEPS } from '@/storage/migrations/steps';
import { PhoneFolder } from '@/storage/node/phone';

import { isOld } from './draft-age';
import type { Outgoing } from './sending';
import type { RecordStore } from './store';
import {
  ANNA,
  fillIn,
  finalOf,
  openStoreOn,
  PLACE,
  rowsIn,
  saveOne,
  syntheticHouseholds,
} from './testing';
import type { VerifiedReceipt } from './types';

const households = syntheticHouseholds(6, 13);
const [household, another] = households;
if (household === undefined || another === undefined) throw new Error('No households were made.');
const { village_id: VILLAGE } = PLACE;

/** What a function is called with: a form half-way, and a household that is saved. */
interface Here {
  readonly draftId: string;
  readonly person: string;
  readonly saved: Outgoing;
}
type Call = (store: RecordStore, here: Here) => unknown;

/** The ways out of a draft. Each is asked for by the member, or finds nothing in it. */
const WAYS_OUT: Readonly<Record<string, Call>> = {
  save: async (store, { draftId }) => {
    const persons = (await store.getDraft(draftId))?.persons ?? [];
    const final = Object.fromEntries(persons.map(({ id, answers }) => [id, answers]));
    return store.save(draftId, finalOf({}, final));
  },
  decline: (store, { draftId }) => store.decline(draftId, VILLAGE),
  discardDraft: (store, { draftId }) => store.discardDraft(draftId),
};

/** Everything else that the store can do. A new function needs its line here. */
const OTHERS: Readonly<Record<string, Call>> = {
  createDraft: (store) => store.createDraft(1, 'meeting'),
  getDraft: (store, { draftId }) => store.getDraft(draftId),
  listDrafts: (store) => store.listDrafts(),
  updateDraft: (store, { draftId }) =>
    store.updateDraft(draftId, () => ({ answers: {}, persons: [] })),
  putAnswer: (store, { draftId }) => store.putAnswer(draftId, null, 'consent_count', 'no'),
  putPlace: (store, { draftId }) => store.putPlace(draftId, PLACE),
  putLocation: (store, { draftId }) => store.putLocation(draftId, null),
  putOnlineCheck: (store, { draftId }) => {
    const said = { mobile: '0123456789', counted: false, taluk: null, date: null };
    return store.putOnlineCheck(draftId, { ...said, day: '2027-03-08' });
  },
  putProgress: (store, { draftId }) => store.putProgress(draftId, { step: 'meeting' }),
  addPerson: (store, { draftId }) => store.addPerson(draftId),
  removePerson: (store, { draftId, person }) => store.removePerson(draftId, person),
  // It takes a draft in which nothing at all was given, and these are none.
  eraseEmptyDraft: (store, { draftId }) => store.eraseEmptyDraft(draftId),
  declinedTally: (store) => store.declinedTally(),
  // The change of a household that is saved is a draft of its own, beside these.
  openChangeDraft: (store, { saved }) => store.openChangeDraft(saved.recordId),
  discardChangeDraft: (store, { draftId }) =>
    expect(store.discardChangeDraft(draftId)).rejects.toMatchObject({ trouble: 'not_saved' }),
  // It takes a change in which nothing was changed, and this is a form of its own.
  eraseEmptyChange: (store, { draftId }) =>
    expect(store.eraseEmptyChange(draftId)).resolves.toBe(false),
  getRecord: (store, { saved }) => store.getRecord(saved.recordId),
  listRecords: (store) => store.listRecords(),
  countWaiting: (store) => store.countWaiting(),
  countStuck: (store) => store.countStuck(),
  countByState: (store) => store.countByState(),
  readRevision: (store, { saved }) => store.readRevision(saved.recordId, 1),
  readContent: (store, { saved }) => store.readContent(saved.recordId),
  verifyAllHashes: (store) => store.verifyAllHashes(),
  readStatus: (store) => store.readStatus(['ref_counter']),
  writeStatus: (store) => store.writeStatus({ update_told: 'required:9' }),
  lastPlace: (store) => store.lastPlace(),
  lastSubCommunity: (store) => store.lastSubCommunity(),
  onlineStopDay: (store) => store.onlineStopDay(),
  stopOnlineChecks: (store) => store.stopOnlineChecks('2027-03-08'),
  phoneMatches: async (store, { draftId }) => store.phoneMatches((await store.getDraft(draftId))!),
  subscribe: (store) => store.subscribe(() => undefined)(),
  'sending.pick': (store) => store.sending.pick(20),
  'sending.letGo': (store, { saved }) => store.sending.letGo([saved]),
  'sending.isWhole': (store, { saved }) => store.sending.isWhole(saved),
  'sending.known': (store, { saved }) => store.sending.known(saved.recordId),
  'sending.keep': (store, { saved }) =>
    store.sending.keep(
      {
        record_id: saved.recordId,
        rev: saved.rev,
        payload_hash: saved.hash,
        ledger_no: 1042,
        ledger_epoch: 1,
        server_time: '2027-03-08T06:12:49.120000Z',
        key_id: '21fe31dfa154a261',
        signature: 'c2lnbmVk',
      } as VerifiedReceipt,
      { to: 'received', answer: 'received', holdReason: null },
    ),
  'sending.noteFailure': (store, { saved }) =>
    store.sending.noteFailure([saved.recordId], { code: 'busy', countsAgainstIt: true }),
  'sending.noteRequest': (store) => store.sending.noteRequest(),
  'sending.noteRun': (store) => store.sending.noteRun('all_sent'),
  'sending.nextDue': (store) => store.sending.nextDue(),
  'sending.serverTime': (store) => store.sending.serverTime(),
  'sending.notes': (store) => store.sending.notes(),
  'sending.note': (store) => store.sending.note({ batch_size: '5' }),
};

/** Three forms at different points, one that is worked on, and a saved household. */
async function phoneWithDrafts() {
  const phone = new PhoneFolder();
  const { store, member } = await openStoreOn(phone);
  await fillIn(store, household!);
  await store.createDraft(1, 'meeting');
  const { recordId: met } = await store.createDraft(1, 'meeting');
  await store.putProgress(met, { atHome: 'no' });
  const kept = await rowsIn(member, 'draft');
  expect(kept).toHaveLength(3);
  const saved = await saveOne(store, another!);
  const { draftId } = await fillIn(store, another!);
  const person = (await store.getDraft(draftId))?.persons[1]?.id ?? '';
  return { phone, store, member, kept, here: { draftId, person, saved } };
}

/** The names of all that a store can do. */
const functionsOf = (store: RecordStore) =>
  [store, store.sending].flatMap((part) =>
    Object.entries(part)
      .filter(([, value]) => typeof value === 'function')
      .map(([name]) => (part === store ? name : `sending.${name}`)),
  );

describe('a draft', () => {
  it('has been looked after in everything that the store can do', async () => {
    const { store } = await openStoreOn(new PhoneFolder());
    const known = [...Object.keys(OTHERS), ...Object.keys(WAYS_OUT)];
    expect(functionsOf(store).sort()).toEqual(known.sort());
  });

  it.each(Object.entries(OTHERS))('is still there after %s', async (_name, call) => {
    const { store, member, kept, here } = await phoneWithDrafts();
    await call(store, here);
    const rows = await rowsIn(member, 'draft');
    expect(rows.slice(0, 3)).toEqual(kept);
    expect(rows[3]).toMatchObject({ record_id: here.draftId });
  });

  it.each(Object.entries(WAYS_OUT))('goes with %s, and no other one', async (_name, call) => {
    const { store, member, kept, here } = await phoneWithDrafts();
    await call(store, here);
    expect(await rowsIn(member, 'draft')).toEqual(kept);
  });

  it('is not taken by the app at 7, 30 or 365 days, whatever is done meanwhile', async () => {
    const { phone, kept } = await phoneWithDrafts();
    const begun = Date.parse(String(kept[0]?.['updated_at']));
    let next = 2;
    for (const days of [0, 7, 30, 365]) {
      const now = new Date(begun + days * 24 * 60 * 60 * 1000);
      const { store, member } = await openStoreOn(phone, ANNA, STEPS, { now: () => now });
      // A day of work: one household saved, one that declined, one given up, one never begun.
      await saveOne(store, households[next++ % households.length]!);
      await store.decline((await fillIn(store, another!)).draftId, VILLAGE);
      await store.discardDraft((await fillIn(store, another!)).draftId);
      const { recordId } = await store.createDraft(1, 'meeting');
      expect(await store.eraseEmptyDraft(recordId)).toBe(true);
      const drafts = await store.listDrafts();
      expect(drafts.map((draft) => isOld(draft, now))).toEqual(drafts.map(() => days >= 7));
      expect((await rowsIn(member, 'draft')).slice(0, 3)).toEqual(kept);
      await member.database.close();
    }
  });
});
