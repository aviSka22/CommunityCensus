/** @jest-environment node */
import { BINA } from '@/services/record-store/testing';
import { PhoneFolder } from '@/storage/node/phone';
import { StorageError } from '@/storage/ports';

import { appOn, familyOf, fillUpTo, quiet, type App } from './testing';

const FAMILY = familyOf(5);

/** Everything was answered, and then the family says No. */
async function refusedAtReview(phone: PhoneFolder): Promise<App> {
  const app = await appOn(phone);
  await app.flow.start();
  app.flow.change('consent', 'consent_count');
  app.flow.answer('consent_count', 'no');
  await quiet();
  return app;
}

/** The next time that Add household is pressed. */
async function openedAgain(phone: PhoneFolder) {
  const { flow, store } = await appOn(phone);
  const { length: drafts } = await store.listDrafts();
  await flow.start();
  const { page, look } = flow.state();
  return { drafts, page, look: look?.at };
}
/** Nothing of the family is there, or the only thing that can be done with it. */
const GONE = { drafts: 0, page: 'meeting', look: undefined };
const AT_THE_NOTICE = { drafts: 1, page: 'consent', look: 'consent_count' };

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
    void flow.next();
    await quiet();
    phone.fault = () => undefined;
    return { steps: step + 1, later: await openedAgain(phone) };
  };
  const whole = await endedAt(Infinity);
  expect(whole.later).toEqual(GONE);
  for (let at = 0; at < whole.steps; at += 1) {
    expect([GONE, AT_THE_NOTICE]).toContainEqual((await endedAt(at)).later);
  }
});

it('a refusal on a phone that could not erase leads back to the notice', async () => {
  const phone = await reviewed();
  const { flow } = await refusedAtReview(phone);
  phone.fault = (step) => {
    if (/: (INSERT|UPDATE|DELETE)/.test(step)) throw new StorageError(10);
  };
  await flow.next();
  expect(flow.state().trouble?.at).toBe('decline');
  // The member was told, and leaves.
  flow.back();
  await quiet();
  expect(flow.state().stage).toBe('closed');
  phone.fault = () => undefined;
  expect(await openedAgain(phone)).toEqual(AT_THE_NOTICE);
});

it('a refusal that another member comes upon is no reason to show the family again', async () => {
  const phone = await reviewed();
  const { flow, world } = await refusedAtReview(phone);
  const other = await appOn(phone, BINA);
  void flow.next();
  world.store = other.store;
  flow.followMember();
  await quiet();
  expect(await other.store.listDrafts()).toEqual([]);
  expect([GONE, AT_THE_NOTICE]).toContainEqual(await openedAgain(phone));
});
