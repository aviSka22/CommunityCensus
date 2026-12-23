/** @jest-environment node */
import { openStoreOn, PLACE } from '@/services/record-store/testing';
import { failing, PhoneFolder } from '@/storage/node/phone';

import { appOn, familyOf, fillUpTo, HERE, lastSaved, problemsOf, type Family } from './testing';

/** What the form does, and no other test would notice if it did not: found by planted faults. */

const FULL = failing(/INSERT|UPDATE|DELETE/, 13);

it('a form that stays open over midnight asks what is asked on the day of Save', async () => {
  const { household, people } = familyOf(1);
  // Tomorrow the child is six, and is asked about school.
  const child = { name: 'Sample', relation: 'grandson', birth: { birth_date: '2021-03-09' } };
  const family: Family = { household, people: [...people, { ...child, studying: 'no' }] };
  const app = await appOn(new PhoneFolder());
  const { flow, store, world } = app;
  await fillUpTo(app, 'review', family);
  const id = flow.state().persons[1]?.id ?? '';
  world.now = new Date('2027-03-08T18:31:00Z');
  await flow.save();
  expect(flow.state()).toMatchObject({ page: 'members', today: '2027-03-09', openCard: id });
  expect(problemsOf(flow)).toEqual([['education', id, 'mandatory_missing']]);
  flow.answer('education', 'never_went_to_school', id);
  await flow.next();
  await flow.save();
  expect((await lastSaved(store)).persons[1]?.answers).toMatchObject({
    education: 'never_went_to_school',
  });
});

it('an unfinished family is opened though a newer draft cannot be drawn by this app', async () => {
  const app = await appOn(new PhoneFolder());
  const { flow, store, world } = app;
  await fillUpTo(app, 'members');
  await flow.close();
  world.now = new Date(world.now.getTime() + 60_000);
  await store.createDraft(9, 'household');
  await store.putProgress((await store.listDrafts())[0]?.recordId ?? '', { atHome: 'yes' });
  await flow.start();
  expect(flow.state().drafts).toMatchObject([{ canOpen: false }, { canOpen: true }]);
  await flow.resume(flow.state().drafts[1]?.id ?? '');
  expect(flow.state()).toMatchObject({
    page: 'members',
    persons: [{ answers: { relation: 'head' } }],
  });
});

it('a page stays until the step to the next one is written', async () => {
  const phone = new PhoneFolder();
  const app = await appOn(phone);
  const { flow } = app;
  await fillUpTo(app, 'respondent');
  phone.fault = FULL;
  await flow.next();
  expect(flow.state()).toMatchObject({ page: 'respondent', trouble: { at: 'answer' } });
});

it('a family that said No is shown no Yes while its answers are erased', async () => {
  const phone = new PhoneFolder();
  const app = await appOn(phone);
  const { flow } = app;
  await fillUpTo(app, 'consent');
  flow.answer('consent_count', 'no');
  await flow.next();
  phone.fault = FULL;
  const going = flow.decline(HERE.village_id);
  flow.answer('consent_count', 'yes');
  await going;
  flow.answer('consent_count', 'yes');
  expect(flow.state()).toMatchObject({
    answers: { consent_count: 'no' },
    trouble: { at: 'decline' },
  });
});

it('Saved counts every household of the member, wherever each one is on its way', async () => {
  const app = await appOn(new PhoneFolder());
  const { flow, store, world } = app;
  await fillUpTo(app, 'review');
  const counts = { saved: 1, received: 2, held: 3, secured: 4, trimmed: 5 };
  world.store = Object.assign(store, { countByState: () => Promise.resolve(counts) });
  await flow.save();
  expect(flow.state().saved).toMatchObject({ ownCount: 15 });
});

it('a refusal never erases the change of a household that is saved', async () => {
  const { member, store } = await openStoreOn(new PhoneFolder());
  const recordId = 'c0c0c0c0-0000-4000-8000-000000000001';
  // No screen of this build begins a change yet.
  await member.database.write((transaction) =>
    transaction.run(
      `INSERT INTO draft (record_id, base_rev, form_version, step, answers, created_at, updated_at)
       VALUES (?, 1, 1, 'review', '{"answers":{},"persons":[],"atHome":null}', 't', 't')`,
      recordId,
    ),
  );
  const refused = { trouble: 'has_saved_revision' };
  await expect(store.decline(recordId, PLACE.village_id)).rejects.toMatchObject(refused);
  expect(await store.listDrafts()).toMatchObject([{ recordId }]);
});
