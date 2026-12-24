/** @jest-environment node */
import { currentName } from '@/storage/member-files';
import { STEPS, STRUCTURE_VERSION } from '@/storage/migrations/steps';
import { failing, PhoneFolder } from '@/storage/node/phone';

import {
  ANNA,
  fillIn,
  killedAtEachStep,
  openStoreOn,
  PLACE,
  saveOne,
  syntheticHouseholds,
} from './testing';

const [household, another] = syntheticHouseholds(2, 13);
if (household === undefined || another === undefined) throw new Error('No households were made.');
const FILE = currentName(ANNA);
const { village_id: VILLAGE } = PLACE;
/** The step that this stage added, as the statements that the storage is given. */
const ADDED = STEPS.find(({ to }) => to === 4)?.statements ?? [];

/** What the app of an earlier structure left: a saved household, a form half-way and one just begun. */
async function phoneOf(structure: number) {
  const phone = new PhoneFolder();
  const { member, store } = await openStoreOn(phone, ANNA, STEPS.slice(0, structure));
  await saveOne(store, another!);
  const { draftId: halfway } = await fillIn(store, household!);
  await store.putProgress(halfway, { atHome: 'yes', consentAt: '2027-03-08T05:40:12Z' });
  await store.putProgress(halfway, { step: 'members' });
  const { recordId: begun } = await store.createDraft(1, 'meeting');
  const drafts = await store.listDrafts();
  expect(drafts.map(({ recordId }) => recordId)).toEqual([begun, halfway]);
  await member.database.close();
  return { phone, drafts, halfway, begun };
}

/** Everything is there after the app was started again, on this structure or another. */
async function isWhole(phone: PhoneFolder, drafts: unknown, structure = STRUCTURE_VERSION) {
  const { member, store } = await openStoreOn(phone);
  expect(member.structure).toBe(structure);
  expect(await store.listDrafts()).toEqual(drafts);
  expect(await store.verifyAllHashes()).toEqual({ looked: 1, wrong: [] });
  await member.database.close();
  const left = Object.keys(phone.look()).filter((name) => /pre-v|closing|aside/.test(name));
  expect(left).toEqual([]);
}

describe.each([1, 2, 3])('the drafts that an app of structure %i left', (from) => {
  it('are as they were, open at the beginning of their page, and stand at a question from now on', async () => {
    const { phone, drafts, halfway } = await phoneOf(from);
    await isWhole(phone, drafts);
    const { store } = await openStoreOn(phone);
    const position = { page: 'members', person: null, code: null };
    expect(await store.getDraft(halfway)).toMatchObject({ step: 'members', position });
    const person = (await store.getDraft(halfway))?.persons[1]?.id ?? '';
    const at = { page: 'members', person, code: 'birth' };
    await store.updateDraft(halfway, (content) => content, at);
    expect(await (await openStoreOn(phone)).store.getDraft(halfway)).toMatchObject({
      step: 'members',
      position: at,
    });
    expect(await store.declinedTally()).toEqual([]);
  });

  it('are all there wherever the app is ended while the file is changed', async () => {
    const { phone, drafts } = await phoneOf(from);
    const kills = await killedAtEachStep(
      phone,
      (one) => Promise.resolve(one),
      (one) => openStoreOn(one),
      (one) => isWhole(one, drafts),
    );
    expect(kills).toBeGreaterThan(40);
  }, 120_000);
});

it.each(ADDED.map((statement) => [statement.split('\n')[0] ?? '', statement]))(
  'every draft is there wherever the app is ended after %s has failed',
  async (_first, statement) => {
    const { phone, drafts } = await phoneOf(3);
    const fault = (step: string) => {
      if (step === `${FILE}: ${statement}`) failing(/^/)(step);
    };
    let failures = 0;
    const kills = await killedAtEachStep(
      phone,
      (one) => Promise.resolve(one),
      (one) => openStoreOn(one),
      async (one, done) => {
        if (!done.includes(`${FILE}: ${statement}`)) return;
        failures += 1;
        // What was wrong may be wrong for one start more.
        one.fault = fault;
        await isWhole(one, drafts, 3);
        one.fault = () => undefined;
        await isWhole(one, drafts);
      },
      fault,
    );
    expect(kills).toBeGreaterThan(failures);
    expect(failures).toBeGreaterThan(8);
  },
  120_000,
);

it('a file that cannot be changed yet still takes answers, a decline and a discard', async () => {
  const { phone, halfway, begun } = await phoneOf(3);
  phone.fault = failing(/ALTER TABLE draft/);
  const { member, store } = await openStoreOn(phone);
  phone.fault = () => undefined;
  expect(member.structure).toBe(3);

  await store.updateDraft(halfway, ({ answers, persons }) => ({ answers, persons }), {
    page: 'respondent',
    person: null,
    code: 'respondent',
  });
  await store.putLocation(halfway, { rule: 'try', reading: null, state: 'none' });
  expect((await store.getDraft(halfway))?.location).toBeNull();
  // There is a place for the page alone.
  expect((await store.getDraft(halfway))?.position).toEqual({
    page: 'respondent',
    person: null,
    code: null,
  });
  // The family's wish does not wait for the count.
  await store.decline(halfway, VILLAGE);
  expect(await store.declinedTally()).toEqual([]);
  await store.discardDraft(begun);
  expect(await store.listDrafts()).toEqual([]);
  await member.database.close();
  await isWhole(phone, []);
});
