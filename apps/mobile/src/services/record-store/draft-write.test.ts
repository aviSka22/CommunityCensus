/** @jest-environment node */
import { currentName } from '@/storage/member-files';
import { STEPS } from '@/storage/migrations/steps';
import { failing, PhoneFolder } from '@/storage/node/phone';

import type { RecordStore } from './store';
import {
  ANNA,
  fillIn,
  killedAtEachStep,
  NOW,
  openStoreOn,
  PLACE,
  rowsIn,
  syntheticHouseholds,
} from './testing';
import { RecordStoreError } from './trouble';
import type { DraftLocation, OnlineCheck } from './types';

const [household, another] = syntheticHouseholds(2, 13);
if (household === undefined || another === undefined) throw new Error('No households were made.');
const COMMIT = `${currentName(ANNA)}: COMMIT`;

const FOUND: DraftLocation = {
  rule: 'try',
  reading: {
    ...{ lat_ud: 10_000_001, lon_ud: 70_000_001, accuracy_m: 34 },
    at: '2027-03-08T05:46:03Z',
  },
  state: 'found',
};
const NOT_COUNTED: OnlineCheck = {
  ...{ mobile: '0123456789', counted: false, taluk: null, date: null },
  day: '2027-03-08',
};

interface Here {
  readonly draftId: string;
  readonly person: string;
}
/** Every way in which something is written in a draft. The one that the form uses comes first. */
const WRITES: Readonly<Record<string, (store: RecordStore, here: Here) => Promise<unknown>>> = {
  updateDraft: (store, { draftId, person }) =>
    store.updateDraft(
      draftId,
      ({ answers, persons }) => ({
        answers: { ...answers, mobile: '0123456789' },
        persons: persons.filter(({ id }) => id !== person),
        presets: ['mobile'],
      }),
      { page: 'household', person: null, code: 'mobile' },
    ),
  putAnswer: (store, { draftId, person }) =>
    store.putAnswer(draftId, person, 'birth', { birth_date: '1980-02-29' }),
  putPlace: (store, { draftId }) => store.putPlace(draftId, { ...PLACE, village_id: 'v2' }),
  putLocation: (store, { draftId }) => store.putLocation(draftId, FOUND),
  putOnlineCheck: (store, { draftId }) => store.putOnlineCheck(draftId, NOT_COUNTED),
  'putProgress, a page': (store, { draftId }) => store.putProgress(draftId, { step: 'review' }),
  'putProgress, the consent': (store, { draftId }) =>
    store.putProgress(draftId, { atHome: 'no', consentAt: '2027-03-08T05:40:12Z' }),
  addPerson: (store, { draftId }) => store.addPerson(draftId),
  removePerson: (store, { draftId, person }) => store.removePerson(draftId, person),
  createDraft: (store) => store.createDraft(1, 'meeting'),
};

/** A form half-way, that stands at a question, and another one that nothing is written in. */
async function phoneWithForms() {
  const phone = new PhoneFolder();
  const { store } = await openStoreOn(phone);
  await fillIn(store, another!);
  const { draftId } = await fillIn(store, household!);
  const person = (await store.getDraft(draftId))?.persons[1]?.id ?? '';
  const at = { page: 'members', person, code: 'work' };
  await store.updateDraft(draftId, (content) => content, at);
  expect((await store.getDraft(draftId))?.position).toEqual(at);
  return { phone, here: { draftId, person } };
}

/** The rows as they stand. An ID that is made anew at each try is only called new. */
async function draftsOn(phone: PhoneFolder, known = '') {
  const { member } = await openStoreOn(phone);
  const said = JSON.stringify(await rowsIn(member, 'draft'));
  await member.database.close();
  return said.replaceAll(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, (id) =>
    known.includes(id) ? id : 'new',
  );
}

describe.each(Object.entries(WRITES))('%s', (_name, write) => {
  it('is on the storage whole or not at all wherever the app is ended', async () => {
    const { phone, here } = await phoneWithForms();
    const known = JSON.stringify(await rowsIn((await openStoreOn(phone)).member, 'draft'));
    const before = await draftsOn(phone, known);
    const whole = phone.twin();
    await write((await openStoreOn(whole)).store, here);
    const after = await draftsOn(whole, known);
    expect(before).toBe(known);
    expect(after).not.toBe(before);
    let written = 0;
    const kills = await killedAtEachStep(
      phone,
      openStoreOn,
      ({ store }) => write(store, here),
      async (one, done) => {
        const isWritten = done.includes(COMMIT);
        expect(await draftsOn(one, known)).toBe(isWritten ? after : before);
        if (isWritten) written += 1;
      },
    );
    expect(kills).toBeGreaterThanOrEqual(3);
    expect(written).toBeGreaterThan(0);
  });

  it.each([
    ['fails', 10, 'storage_failed'],
    ['is full', 13, 'storage_full'],
  ])('changes no byte of any draft where the storage %s', async (_what, code, trouble) => {
    const { phone, here } = await phoneWithForms();
    const { store, member } = await openStoreOn(phone);
    const before = await rowsIn(member, 'draft');
    for (const at of [/BEGIN/, /(INSERT|UPDATE)/, /COMMIT/]) {
      phone.fault = failing(at, code);
      const ended = await write(store, here).then(
        () => 'written',
        (error: unknown) => (error instanceof RecordStoreError ? error.trouble : String(error)),
      );
      phone.fault = () => undefined;
      expect([at, ended]).toEqual([at, trouble]);
      expect(await rowsIn(member, 'draft')).toEqual(before);
    }
    // The same store goes on as soon as there is room again.
    await write(store, here);
    expect(await rowsIn(member, 'draft')).not.toEqual(before);
  });
});

it('keeps the location and the word of the server beside the answers, whichever is written last', async () => {
  const { phone, here } = await phoneWithForms();
  const { draftId } = here;
  const { store } = await openStoreOn(phone);
  expect((await store.getDraft(draftId))?.location).toBeNull();
  await store.putLocation(draftId, FOUND);
  const before = await store.getDraft(draftId);
  await store.putOnlineCheck(draftId, NOT_COUNTED);
  await store.putAnswer(draftId, null, 'mobile', '0123456789');
  await store.putLocation(draftId, { ...FOUND, rule: 'required' });
  expect(await (await openStoreOn(phone)).store.getDraft(draftId)).toEqual({
    ...before,
    answers: { ...before?.answers, mobile: '0123456789' },
    position: { page: 'members', person: null, code: 'mobile' },
    location: { ...FOUND, rule: 'required' },
    onlineCheck: NOT_COUNTED,
  });
  await store.putLocation(draftId, null);
  expect((await store.getDraft(draftId))?.location).toBeNull();
});

it('is as old as what was given last in it, whatever the phone has found since', async () => {
  const { phone, here } = await phoneWithForms();
  const { draftId } = here;
  const tomorrow = new Date(NOW.getTime() + 24 * 60 * 60 * 1000);
  const { store } = await openStoreOn(phone, ANNA, STEPS, { now: () => tomorrow });
  const before = await store.getDraft(draftId);
  await store.putLocation(draftId, FOUND);
  await store.putOnlineCheck(draftId, NOT_COUNTED);
  const found = { ...before, location: FOUND, onlineCheck: NOT_COUNTED };
  expect(await store.getDraft(draftId)).toEqual(found);
  await store.putPlace(draftId, PLACE);
  expect(await store.getDraft(draftId)).toEqual({
    ...found,
    place: PLACE,
    updatedAt: '2027-03-09T05:46:03Z',
  });
});

it('says nothing of the family in the error of a write that did not work', async () => {
  const { phone, here } = await phoneWithForms();
  const { store } = await openStoreOn(phone);
  phone.fault = failing(/UPDATE/, 13);
  const { draftId } = here;
  for (const write of [
    store.putAnswer(draftId, null, 'head_name', 'Synthetika'),
    store.putLocation(draftId, FOUND),
    store.putOnlineCheck(draftId, NOT_COUNTED),
  ]) {
    const error = await write.then(
      () => null,
      (caught: Error) => caught,
    );
    expect(error).toBeInstanceOf(RecordStoreError);
    expect(`${error} ${error?.stack} ${JSON.stringify(error)}`).not.toMatch(
      /Synthetika|head_name|0000001|0123456789/,
    );
  }
});
