/** @jest-environment node */
import { STATE_ID } from '@/services/location/rule';
import { TRY_SECONDS } from '@/services/location/service';
import { fixOf } from '@/services/location/testing';
import { chainOf } from '@/services/places/testing';
import type { DraftLocation, LocationRule, Reading } from '@/services/record-store/types';
import { PhoneFolder } from '@/storage/node/phone';

import type { Page } from './pages';
import {
  appOn,
  familyOf,
  fillPage,
  fillUpTo,
  HERE,
  lastSaved,
  openNewest,
  quiet,
  THERE,
  type App,
} from './testing';

const FAMILY = familyOf(1);
const [DISTRICT_HERE, DISTRICT_THERE] = [HERE, THERE].map((place) => chainOf(place)[0] ?? place);

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
});
afterEach(() => {
  jest.useRealTimers();
});

/** The phone's clock and its timers go on together. */
async function pass(app: App, seconds: number) {
  app.world.now = new Date(app.world.now.getTime() + seconds * 1000);
  jest.advanceTimersByTime(seconds * 1000);
  await quiet();
}
type Given = Readonly<Record<string, LocationRule>>;

/** An app under these rules, that stands at a page. Its phone does not find itself yet. */
async function appAt(page: Page, rules: Given = {}, phone = new PhoneFolder()) {
  const app = await appOn(phone);
  app.world.rules = new Map(Object.entries(rules));
  await fillUpTo(app, page, FAMILY);
  await quiet();
  return app;
}
/** The household that was begun last, opened again on a phone that was started anew. */
async function openedAgain(phone: PhoneFolder, rules: Given = {}) {
  const app = await appOn(phone);
  app.world.rules = new Map(Object.entries(rules));
  await openNewest(app.flow);
  await quiet();
  return app;
}
async function give(app: App, accuracy: number) {
  app.phoneLocation.give(fixOf(accuracy));
  await quiet();
}
const reading = (accuracy_m: number, second = '03'): Reading => ({
  ...{ lat_ud: 10_000_000, lon_ud: 70_000_000, accuracy_m },
  at: `2027-03-08T05:46:${second}Z`,
});
const shown = ({ flow }: App) => flow.state().location;
const kept = async ({ store }: App): Promise<DraftLocation | null | undefined> =>
  (await store.listDrafts())[0]?.location;
const looks = ({ phoneLocation: { wanted, listeners } }: App) => ({
  attempts: wanted.filter((what) => what === 'watch').length,
  listeners,
});

describe('the phone looks for where it is', () => {
  it('from the Place page on, as soon as the district is known', async () => {
    const app = await appAt('place');
    expect(app.phoneLocation.wanted).toEqual([]);
    expect(shown(app)).toBeNull();
    app.flow.choosePlace(DISTRICT_HERE!);
    await quiet();
    expect(looks(app)).toEqual({ attempts: 1, listeners: 1 });
    expect(shown(app)).toEqual({ rule: 'try', reading: null, state: 'trying' });
    expect(app.flow.secondsLeft()).toBe(TRY_SECONDS);
    app.flow.choosePlace(HERE);
    await app.flow.next();
    await pass(app, 12.5);
    expect(app.flow.state().page).toBe('household');
    expect(looks(app)).toEqual({ attempts: 1, listeners: 1 });
    expect(app.flow.secondsLeft()).toBe(48);
    // The phone is given another time, an hour before.
    app.world.now = new Date(app.world.now.getTime() - 60 * 60 * 1000);
    expect(app.flow.secondsLeft()).toBe(TRY_SECONDS);
  });

  it('at once where the place of the last household is offered', async () => {
    const app = await appAt('review');
    await app.flow.save();
    const before = looks(app);
    expect(before).toEqual({ attempts: 1, listeners: 0 });
    await app.flow.startNew();
    app.flow.meetAt('yes');
    await app.flow.next();
    fillPage(app.flow, FAMILY);
    await quiet();
    expect(app.flow.state().page).toBe('consent');
    expect(looks(app)).toEqual(before);
    await app.flow.next();
    await quiet();
    expect(app.flow.state()).toMatchObject({ page: 'place', place: HERE });
    expect(looks(app)).toEqual({ attempts: 2, listeners: 1 });
  });

  it('for a minute at most, and keeps the best that it has found', async () => {
    const app = await appAt('household');
    await pass(app, 5);
    for (const accuracy of [420, 63, 90]) await give(app, accuracy);
    expect(shown(app)).toEqual({ rule: 'try', reading: reading(63, '08'), state: 'trying' });
    expect(await kept(app)).toEqual(shown(app));
    await pass(app, TRY_SECONDS - 5 - 0.001);
    expect(looks(app).listeners).toBe(1);
    await pass(app, 0.001);
    expect(looks(app)).toEqual({ attempts: 1, listeners: 0 });
    expect(shown(app)).toEqual({ rule: 'try', reading: reading(63, '08'), state: 'found' });
    expect(await kept(app)).toEqual(shown(app));
    expect(app.flow.secondsLeft()).toBe(0);
    // Nothing begins by itself after it, whatever is answered.
    fillPage(app.flow, FAMILY);
    await app.flow.next();
    await pass(app, 10 * TRY_SECONDS);
    expect(looks(app)).toEqual({ attempts: 1, listeners: 0 });
  });

  it('for another minute when the member asks for it, and a worse one takes nothing away', async () => {
    const app = await appAt('household');
    await pass(app, TRY_SECONDS);
    expect(shown(app)).toEqual({ rule: 'try', reading: null, state: 'none' });
    app.flow.lookAgain();
    await quiet();
    expect(shown(app)).toEqual({ rule: 'try', reading: null, state: 'trying' });
    expect(app.flow.secondsLeft()).toBe(TRY_SECONDS);
    await give(app, 48);
    await pass(app, TRY_SECONDS);
    app.flow.lookAgain();
    await quiet();
    await give(app, 700);
    expect(shown(app)).toMatchObject({ reading: { accuracy_m: 48 }, state: 'trying' });
    // Asked for in the middle of an attempt, a new one takes its place.
    app.flow.lookAgain();
    await quiet();
    expect(looks(app)).toEqual({ attempts: 4, listeners: 1 });
    await give(app, 9);
    expect(shown(app)).toMatchObject({ reading: { accuracy_m: 9 }, state: 'found' });
    expect(looks(app).listeners).toBe(0);
  });

  it('and is not allowed to, which the form says and goes on', async () => {
    const app = await appAt('meeting');
    app.phoneLocation.allows = false;
    await fillUpTo(app, 'household', FAMILY);
    await quiet();
    expect(shown(app)).toEqual({ rule: 'try', reading: null, state: 'refused' });
    expect(looks(app)).toEqual({ attempts: 0, listeners: 0 });
    // The member allows it in the settings of the phone, and comes back.
    app.flow.inFront(false);
    app.phoneLocation.allows = true;
    app.flow.inFront(true);
    await quiet();
    expect(shown(app)).toEqual({ rule: 'try', reading: null, state: 'trying' });
    expect(looks(app)).toEqual({ attempts: 1, listeners: 1 });
  });
});

/** Every way in which the form is left, or is not on the screen any more. */
const ENDS: Readonly<Record<string, (app: App) => unknown>> = {
  'the household is saved': ({ flow }) => flow.save(),
  'the form is closed': ({ flow }) => flow.close(),
  async 'the member goes back, out of the form'({ flow }) {
    // From the first page, which has none before it.
    while (flow.state().page !== 'meeting') {
      flow.back();
      await quiet();
    }
    flow.back();
  },
  'another app covers this one': ({ flow }) => flow.inFront(false),
  'somebody else signs in': ({ flow, world }) => {
    world.store = null;
    flow.followMember();
  },
  'the family changes its mind': ({ flow }) => {
    flow.change('consent', 'consent_count');
    flow.answer('consent_count', 'no');
  },
  'the family is met somewhere else after all': ({ flow }) => {
    flow.change('meeting', 'at_home');
    flow.meetAt('no');
  },
};

describe('nothing listens to the phone any more', () => {
  it.each(Object.entries(ENDS))('as soon as %s', async (_when, leave) => {
    const app = await appAt('review');
    await pass(app, 3);
    expect(looks(app)).toEqual({ attempts: 1, listeners: 1 });
    // The clock stands still, so none of a second has passed.
    await leave(app);
    await quiet();
    expect(looks(app)).toEqual({ attempts: 1, listeners: 0 });
    // A place that was on its way is not taken either.
    const { location } = app.flow.state();
    await give(app, 5);
    await pass(app, 5 * 60);
    expect(app.flow.state().location).toEqual(location);
    expect(looks(app)).toEqual({ attempts: 1, listeners: 0 });
    expect(jest.getTimerCount()).toBe(0);
  });

  it('for a quarter of an hour on Home, before a form and after one', async () => {
    const app = await appOn(new PhoneFolder());
    app.world.rules = new Map([[STATE_ID, 'required']]);
    await pass(app, 5 * 60);
    expect(app.phoneLocation.wanted).toEqual([]);
    await fillUpTo(app, 'members', FAMILY);
    await app.flow.close();
    const { length } = app.phoneLocation.wanted;
    await pass(app, 5 * 60);
    app.flow.inFront(false);
    await pass(app, 5 * 60);
    app.flow.inFront(true);
    await pass(app, 5 * 60);
    expect(app.phoneLocation.wanted).toHaveLength(length);
    expect(looks(app).listeners).toBe(0);
  });
});

describe('a form that comes back', () => {
  it('looks again where nothing was found yet, and not where something was', async () => {
    const app = await appAt('household');
    app.flow.inFront(false);
    app.flow.inFront(true);
    await quiet();
    expect(looks(app)).toEqual({ attempts: 2, listeners: 1 });
    await give(app, 150);
    app.flow.inFront(false);
    app.flow.inFront(true);
    await quiet();
    expect(looks(app)).toEqual({ attempts: 2, listeners: 0 });
    expect(shown(app)).toEqual({ rule: 'try', reading: reading(150), state: 'found' });
  });

  it('has the best reading of an app that was ended while it looked', async () => {
    const phone = new PhoneFolder();
    const app = await appAt('household', { [STATE_ID]: 'required' }, phone);
    const nothingYet = await openedAgain(phone.twin(), { [STATE_ID]: 'required' });
    expect(looks(nothingYet)).toEqual({ attempts: 1, listeners: 1 });
    expect(shown(nothingYet)).toEqual({ rule: 'required', reading: null, state: 'trying' });

    await give(app, 77);
    const later = await openedAgain(phone.twin(), { [STATE_ID]: 'required' });
    expect(shown(later)).toEqual({ rule: 'required', reading: reading(77), state: 'found' });
    expect(later.phoneLocation.wanted).toEqual([]);
  });

  it('looks also where it was left with half a place, under the rule that it had', async () => {
    const phone = new PhoneFolder();
    const rules = { [DISTRICT_HERE!.id]: 'required' } as const;
    const app = await appAt('place', rules, phone);
    app.flow.choosePlace(DISTRICT_HERE!);
    await quiet();
    expect(shown(app)).toEqual({ rule: 'required', reading: null, state: 'trying' });
    const later = await openedAgain(phone.twin(), rules);
    expect(later.flow.state()).toMatchObject({ page: 'place', place: null });
    expect(shown(later)).toEqual({ rule: 'required', reading: null, state: 'trying' });
    expect(looks(later)).toEqual({ attempts: 1, listeners: 1 });
  });

  it('is as old as it was where it was only looked into, whatever the phone finds', async () => {
    const { flow, store, world, ...app } = await appAt('household');
    await flow.close();
    const [before] = await store.listDrafts();
    world.now = new Date(world.now.getTime() + 8 * 24 * 60 * 60 * 1000);
    await openNewest(flow);
    await quiet();
    await give({ flow, store, world, ...app }, 15);
    await flow.close();
    const [after] = await store.listDrafts();
    expect(after).toEqual({ ...before, location: { ...before?.location, ...after?.location } });
    expect(after?.location).toMatchObject({ reading: { accuracy_m: 15 }, state: 'found' });
    await flow.start();
    const { updatedAt: changedAt } = before!;
    expect(flow.state().drafts).toMatchObject([{ changedAt, isOld: true }]);
  });

  it('forgets what was found where the family is met somewhere else after all', async () => {
    const app = await appAt('household');
    await give(app, 40);
    expect(await kept(app)).toMatchObject({ reading: { accuracy_m: 40 } });
    app.flow.change('meeting', 'at_home');
    app.flow.meetAt('no');
    await quiet();
    expect([shown(app), await kept(app)]).toEqual([null, null]);
    expect(looks(app)).toEqual({ attempts: 1, listeners: 0 });
  });

  it('looks for one that an app before this stage has begun', async () => {
    const phone = new PhoneFolder();
    const app = await appAt('household', {}, phone);
    const { recordId } = (await app.store.listDrafts())[0]!;
    await app.flow.close();
    await app.store.putLocation(recordId, null);
    const later = await openedAgain(phone);
    expect(later.flow.state().page).toBe('household');
    expect(looks(later)).toEqual({ attempts: 1, listeners: 1 });
  });
});

describe('the rule', () => {
  const RULES = { [STATE_ID]: 'off', [DISTRICT_HERE!.id]: 'required' } as const;

  it('is that of the district on the Place page, and another district has another', async () => {
    const app = await appAt('place', RULES);
    app.flow.choosePlace(DISTRICT_THERE!);
    await quiet();
    expect(shown(app)).toEqual({ rule: 'off', reading: null, state: 'none' });
    expect(app.phoneLocation.wanted).toEqual([]);
    app.flow.choosePlace(HERE);
    await quiet();
    expect(shown(app)).toEqual({ rule: 'required', reading: null, state: 'trying' });
    await give(app, 60);
    // What was found under it is forgotten where nobody is to look.
    app.flow.choosePlace(THERE);
    await quiet();
    expect(shown(app)).toEqual({ rule: 'off', reading: null, state: 'none' });
    expect(await kept(app)).toEqual(shown(app));
    expect(looks(app)).toEqual({ attempts: 1, listeners: 0 });
    expect(jest.getTimerCount()).toBe(0);
  });

  it('goes on with the same attempt where only the word for a missing one changes', async () => {
    const app = await appAt('place', { [DISTRICT_HERE!.id]: 'required' });
    app.flow.choosePlace(HERE);
    await quiet();
    await give(app, 300);
    app.flow.choosePlace(THERE);
    await quiet();
    expect(shown(app)).toEqual({ rule: 'try', reading: reading(300), state: 'trying' });
    expect(looks(app)).toEqual({ attempts: 1, listeners: 1 });
  });

  it('is what the server has said last when the member goes on from the Place page', async () => {
    const app = await appAt('place');
    app.flow.choosePlace(HERE);
    await quiet();
    app.world.rules = new Map(Object.entries(RULES));
    await app.flow.next();
    expect(shown(app)).toMatchObject({ rule: 'required' });
    // From there on it stays, also in the draft that is opened again.
    app.world.rules = new Map([[STATE_ID, 'off']]);
    fillPage(app.flow, FAMILY);
    await app.flow.next();
    expect(shown(app)).toMatchObject({ rule: 'required' });
    await app.flow.close();
    await openNewest(app.flow);
    expect(shown(app)).toMatchObject({ rule: 'required', state: 'trying' });
  });

  it('that changed is that of the next household, in this district alone', async () => {
    const app = await appAt('place', { [STATE_ID]: 'off' });
    app.flow.choosePlace(THERE);
    await fillUpTo(app, 'review', FAMILY);
    await app.flow.save();
    expect((await lastSaved(app.store)).location).toEqual({ reason: 'rule_off' });
    app.world.rules = new Map(Object.entries(RULES));
    const saveIn = async (place: typeof HERE) => {
      await app.flow.startNew();
      while (app.flow.state().page !== 'review') {
        fillPage(app.flow, FAMILY);
        if (app.flow.state().page === 'place') app.flow.choosePlace(place);
        await app.flow.next();
        // It is the family that was saved before.
        await app.flow.passDuplicate();
      }
      await app.flow.save();
      return app.flow.state();
    };
    expect(await saveIn(THERE)).toMatchObject({ stage: 'saved' });
    expect(app.phoneLocation.wanted).toEqual([]);
    expect(await saveIn(HERE)).toMatchObject({ stage: 'form', isAskedWhy: true });
  });
});
