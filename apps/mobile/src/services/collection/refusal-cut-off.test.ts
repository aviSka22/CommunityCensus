/** @jest-environment node */
import { BINA } from '@/services/record-store/testing';
import { failing, PhoneFolder } from '@/storage/node/phone';

import { isBehind, PAGES } from './pages';
import { appOn, familyOf, fillUpTo, HERE, openNewest, quiet, type App } from './testing';

const FAMILY = familyOf(5);
const HEAD = FAMILY.household['head_name'] ?? '';

/** Everything was answered, and then the family says No. */
async function refusedAtReview(phone: PhoneFolder): Promise<App> {
  const app = await appOn(phone);
  await openNewest(app.flow);
  app.flow.change('consent', 'consent_count');
  app.flow.answer('consent_count', 'no');
  await quiet();
  return app;
}

/** The next time that Add household is pressed, and the household is taken from the list. */
async function openedAgain(phone: PhoneFolder) {
  const { flow, store } = await appOn(phone);
  const { length: drafts } = await store.listDrafts();
  const { length: villages } = await store.declinedTally();
  await openNewest(flow);
  const { page, look } = flow.state();
  return { drafts, villages, page, look: look?.at };
}
/** Counted and gone, or whole and not counted. Then the question is the only thing that is shown. */
const GONE = { drafts: 0, villages: 1, page: 'meeting', look: undefined };
const AT_THE_NOTICE = { drafts: 1, villages: 0, page: 'consent', look: 'consent_count' };

async function reviewed(): Promise<PhoneFolder> {
  const phone = new PhoneFolder();
  const app = await appOn(phone);
  await fillUpTo(app, 'review', FAMILY);
  await app.flow.close();
  return phone;
}

it('a refusal that the end of the app cuts off leads back to the notice, or to nothing', async () => {
  const prepared = await reviewed();
  const endedAt = async (at: number) => {
    const phone = prepared.twin();
    const { flow } = await refusedAtReview(phone);
    let step = -1;
    phone.fault = () => {
      step += 1;
      if (step === at) phone.kill();
    };
    void flow.next().then(() => flow.decline(HERE.village_id));
    await quiet();
    phone.fault = () => undefined;
    return { steps: step + 1, later: await openedAgain(phone) };
  };
  const whole = await endedAt(Infinity);
  expect(whole.later).toEqual(GONE);
  expect(whole.steps).toBeGreaterThan(5);
  for (let at = 0; at < whole.steps; at += 1) {
    expect([GONE, AT_THE_NOTICE]).toContainEqual((await endedAt(at)).later);
  }
});

it('a refusal on a phone that could not erase leads back to the notice', async () => {
  const phone = await reviewed();
  const { flow } = await refusedAtReview(phone);
  phone.fault = failing(/INSERT|UPDATE|DELETE/, 10);
  await flow.next();
  await flow.decline(HERE.village_id);
  expect(flow.state().trouble?.at).toBe('decline');
  // The member was told, goes back to the notice and leaves from there.
  flow.back();
  flow.back();
  await flow.close();
  expect(flow.state().stage).toBe('closed');
  phone.fault = () => undefined;
  expect(await openedAgain(phone)).toEqual(AT_THE_NOTICE);
});

it.each(['asked', 'confirmed'])(
  'a refusal that another member comes upon when the village is %s shows the family to nobody',
  async (when) => {
    const phone = await reviewed();
    const { flow, world } = await refusedAtReview(phone);
    const other = await appOn(phone, BINA);
    if (when === 'confirmed') {
      await flow.next();
      void flow.decline(HERE.village_id);
    } else void flow.next();
    world.store = other.store;
    flow.followMember();
    await quiet();
    expect(await other.store.listDrafts()).toEqual([]);
    expect(await other.store.declinedTally()).toEqual([]);
    expect([GONE, AT_THE_NOTICE]).toContainEqual(await openedAgain(phone));
  },
);

it('no way back from that notice shows what the family had said', async () => {
  const phone = await reviewed();
  await refusedAtReview(phone);
  const { flow } = await appOn(phone);
  const seen: string[] = [];
  flow.subscribe(() => seen.push(flow.state().page));
  await flow.start();
  expect(flow.state().drafts).toMatchObject([{ headName: HEAD, step: 1 }]);
  await flow.resume(flow.state().drafts[0]?.id ?? '');
  while (flow.state().stage === 'form') {
    flow.back();
    await quiet();
  }
  expect(new Set(seen)).toEqual(new Set(['meeting', 'consent']));
  // It is unfinished still, and a yes leads on through its answers.
  await openNewest(flow);
  await flow.next();
  flow.answer('consent_count', 'yes');
  await flow.next();
  expect(flow.state()).toMatchObject({ page: 'place', place: HERE });
});

it.each(PAGES)(
  'without a yes nothing opens behind the notice: left on the page %s',
  async (page) => {
    const { flow, store } = await appOn(new PhoneFolder());
    const { recordId } = await store.createDraft(1, page);
    await store.putProgress(recordId, { atHome: 'yes' });
    await store.putAnswer(recordId, null, 'head_name', HEAD);
    await openNewest(flow);
    expect(flow.state().page).toBe(isBehind(page, 'consent') ? 'consent' : page);
  },
);
