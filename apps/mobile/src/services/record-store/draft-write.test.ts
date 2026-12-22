/** @jest-environment node */
import { currentName } from '@/storage/member-files';
import { failing, PhoneFolder } from '@/storage/node/phone';

import type { RecordStore } from './store';
import {
  ANNA,
  fillIn,
  killedAtEachStep,
  openStoreOn,
  PLACE,
  rowsIn,
  syntheticHouseholds,
} from './testing';
import { RecordStoreError } from './trouble';

const [household, another] = syntheticHouseholds(2, 13);
if (household === undefined || another === undefined) throw new Error('No households were made.');
const COMMIT = `${currentName(ANNA)}: COMMIT`;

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

it('says nothing of the family in the error of a write that did not work', async () => {
  const { phone, here } = await phoneWithForms();
  const { store } = await openStoreOn(phone);
  phone.fault = failing(/UPDATE/, 13);
  const error = await store.putAnswer(here.draftId, null, 'head_name', 'Synthetika').then(
    () => null,
    (caught: Error) => caught,
  );
  expect(error).toBeInstanceOf(RecordStoreError);
  expect(`${error} ${error?.stack} ${JSON.stringify(error)}`).not.toMatch(/Synthetika|head_name/);
});
