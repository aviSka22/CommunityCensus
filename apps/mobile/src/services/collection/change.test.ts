/** @jest-environment node */
import { openStoreOn, rowsIn } from '@/services/record-store/testing';
import { failing, PhoneFolder } from '@/storage/node/phone';

import { appOn, contentOf, familyOf, fillPage, fillUpTo, THERE } from './testing';
import type { Page } from './pages';

/** A family of five is saved, and opened from its page to be changed (S18). */
async function changing() {
  const phone = new PhoneFolder();
  const app = await appOn(phone);
  const { flow, store } = app;
  await fillUpTo(app, 'review');
  await flow.save();
  expect(flow.state().stage).toBe('saved');
  await flow.close();
  const [saved] = await store.listRecords();
  const id = saved?.id ?? '';
  const before = await contentOf(store, id);
  const open = async () => {
    if ((await store.getDraft(id)) === null) await store.openChangeDraft(id);
    await flow.resume(id);
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'review', isChanging: false });
  };
  await open();
  /** Whether the household goes with the next run. */
  const isSent = async () => {
    const picked = await store.sending.pick(20);
    store.sending.letGo(picked);
    return picked.some(({ recordId }) => recordId === id);
  };
  /** The unfinished households of the phone, by what stands on its storage. */
  const drafts = async () => {
    const { member } = await openStoreOn(phone.twin());
    return (await rowsIn(member, 'draft')).map((row) => row['record_id']);
  };
  return { ...app, phone, id, before, open, isSent, drafts };
}
/** One tap on the phone's own Back, and all that comes of it. */
async function goBack(flow: Awaited<ReturnType<typeof changing>>['flow']) {
  flow.back();
  for (let turn = 0; turn < 40; turn += 1) await new Promise(setImmediate);
}

describe('the change of a saved household', () => {
  it('is left with one Back from Review, where the form of a new one goes back page by page', async () => {
    const { flow } = await changing();
    await goBack(flow);
    expect(flow.state().stage).toBe('closed');
    await fillUpTo({ flow }, 'review');
    await goBack(flow);
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'respondent' });
  });

  it('leaves nothing open where the member has only looked, and the household is sent', async () => {
    const { flow, id, before, store, isSent, drafts } = await changing();
    expect(await isSent()).toBe(false);
    await goBack(flow);
    expect(await drafts()).toEqual([]);
    expect(await isSent()).toBe(true);
    expect(await contentOf(store, id)).toEqual(before);
    expect(await store.readRevision(id, 2)).toBeNull();
  });

  it.each<[Page, string]>([
    ['meeting', 'at_home'],
    ['place', 'place'],
    ['household', 'mobile'],
    ['members', 'birth'],
    ['respondent', 'respondent'],
  ])('leaves nothing open where a question was looked at too: %s', async (page, code) => {
    const { flow, isSent, drafts } = await changing();
    const person = page === 'members' ? (flow.state().persons[1]?.id ?? null) : null;
    flow.change(page, code, person);
    expect(flow.state()).toMatchObject({ page, isChanging: true });
    await flow.next();
    expect(flow.state()).toMatchObject({ page: 'review', isChanging: false });
    // Back from the question itself leads to Review, and not out of the form.
    flow.change(page, code, person);
    await goBack(flow);
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'review' });
    await goBack(flow);
    expect(flow.state().stage).toBe('closed');
    expect(await drafts()).toEqual([]);
    expect(await isSent()).toBe(true);
  });

  it('stays open with what was changed, holds the household back, and is found again', async () => {
    const { flow, id, open, isSent, drafts, store } = await changing();
    flow.change('household', 'mobile');
    flow.answer('mobile', '0123456789');
    await goBack(flow);
    await goBack(flow);
    expect(flow.state().stage).toBe('closed');
    expect(await drafts()).toEqual([id]);
    expect(await isSent()).toBe(false);
    // Add household shows it, and says what it is.
    await flow.start();
    expect(flow.state()).toMatchObject({
      stage: 'choose',
      drafts: [{ id, isChange: true, canOpen: true, canDiscard: false, step: 5 }],
    });
    await flow.close();
    await open();
    expect(flow.state().answers['mobile']).toBe('0123456789');
    await flow.save();
    expect(flow.state().stage).toBe('saved');
    expect(await store.readContent(id)).toMatchObject({
      rev: 2,
      answers: { mobile: '0123456789' },
    });
    expect(await store.readRevision(id, 1)).not.toBeNull();
    expect(await isSent()).toBe(true);
  });

  it('is a change also where the last letters were typed right before Back', async () => {
    const { flow, id, drafts, store } = await changing();
    flow.change('members', 'name', flow.state().persons[1]?.id ?? null);
    flow.answer('name', 'Anjali', flow.state().persons[1]?.id ?? null);
    await goBack(flow);
    await goBack(flow);
    expect(await drafts()).toEqual([id]);
    expect((await store.getDraft(id))?.persons[1]?.answers['name']).toBe('Anjali');
  });

  it('is a change where the family lives somewhere else, or was met there', async () => {
    for (const act of ['place', 'meeting'] as const) {
      const { flow, id, drafts } = await changing();
      flow.change(act, act === 'place' ? 'place' : 'at_home');
      if (act === 'place') flow.choosePlace(THERE);
      else flow.meetAt('no');
      await goBack(flow);
      await goBack(flow);
      expect(await drafts()).toEqual([id]);
    }
  });

  it('stays in the list where the phone cannot take it back, and goes the next time', async () => {
    const { flow, phone, id, open, drafts } = await changing();
    phone.fault = failing(/DELETE FROM draft/, 13);
    await goBack(flow);
    expect(flow.state().stage).toBe('closed');
    phone.fault = () => undefined;
    expect(await drafts()).toEqual([id]);
    await open();
    await goBack(flow);
    expect(await drafts()).toEqual([]);
  });

  it('is left alone by a member who signs in while it is taken back', async () => {
    const { flow, world } = await changing();
    flow.back();
    world.store = null;
    flow.followMember();
    for (let turn = 0; turn < 40; turn += 1) await new Promise(setImmediate);
    expect(flow.state()).toMatchObject({ stage: 'closed', trouble: null });
  });
});

it('a new household is never taken for a change: its form stays with what was given', async () => {
  const phone = new PhoneFolder();
  const app = await appOn(phone);
  await app.flow.start();
  fillPage(app.flow, familyOf(1));
  await goBack(app.flow);
  expect(await app.store.listDrafts()).toHaveLength(1);
});
