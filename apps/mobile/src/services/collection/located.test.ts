/** @jest-environment node */
import { STATE_ID } from '@/services/location/rule';
import { TRY_SECONDS } from '@/services/location/service';
import { fixOf } from '@/services/location/testing';
import { copyAsChange, openStoreOn } from '@/services/record-store/testing';
import type { LocationRule, WhyNone } from '@/services/record-store/types';
import { failing, PhoneFolder } from '@/storage/node/phone';

import { appOn, familyOf, fillUpTo, lastSaved, quiet, type App } from './testing';

const FAMILY = familyOf(2);

/** A form that stands at Review under this rule, on a phone that has not found itself. */
async function atReview(
  rule: LocationRule,
  phone = new PhoneFolder(),
  allows = true,
  family = FAMILY,
) {
  const app = await appOn(phone);
  app.world.rules = new Map([[STATE_ID, rule]]);
  app.phoneLocation.allows = allows;
  await fillUpTo(app, 'review', family);
  await quiet();
  return app;
}
const give = async (app: App, accuracy: number) => {
  app.phoneLocation.give(fixOf(accuracy));
  await quiet();
};
/** What the bytes say of where the household is. */
const said = async ({ store }: App) => {
  const { location, flags, at_home: atHome } = await lastSaved(store);
  return { location, flags, atHome };
};
const READING = {
  ...{ lat_ud: 10_000_000, lon_ud: 70_000_000, accuracy_m: 35 },
  at: '2027-03-08T05:46:03Z',
};

describe('a household is saved', () => {
  it.each<[string, LocationRule, (app: App) => unknown, object, readonly string[]]>([
    ['with Off, and nobody looks', 'off', () => undefined, { reason: 'rule_off' }, []],
    ['with Try and what was found', 'try', (app) => give(app, 35), READING, []],
    ['with Try and nothing found', 'try', () => undefined, { reason: 'no_reading' }, []],
    ['with Required and what was found', 'required', (app) => give(app, 35), READING, []],
  ])('%s', async (_what, rule, act, location, flags) => {
    const app = await atReview(rule);
    await act(app);
    const listening: number[] = [];
    const save = app.store.save.bind(app.store);
    jest.spyOn(app.store, 'save').mockImplementation((...given) => {
      listening.push(app.phoneLocation.listeners);
      return save(...given);
    });
    await app.flow.save();
    // The phone has stopped looking before the household is written.
    expect(listening).toEqual([0]);
    expect(app.flow.state()).toMatchObject({ stage: 'saved', isAskedWhy: false });
    expect(await said(app)).toEqual({ location, flags, atHome: 'yes' });
    expect(app.phoneLocation.wanted).toEqual(rule === 'off' ? [] : ['isAllowed', 'watch']);
    expect(app.phoneLocation.listeners).toBe(0);
  });

  it('with Try where the member does not allow it', async () => {
    const app = await atReview('try', new PhoneFolder(), false);
    await app.flow.save();
    expect(await said(app)).toMatchObject({
      location: { reason: 'permission_refused' },
      flags: [],
    });
  });

  it('without one question to the phone where the family is met somewhere else', async () => {
    const app = await appOn(new PhoneFolder());
    app.world.rules = new Map([[STATE_ID, 'required']]);
    await app.flow.start();
    app.flow.meetAt('no');
    await app.flow.next();
    await fillUpTo({ ...app, flow: { ...app.flow, start: () => Promise.resolve() } }, 'review');
    expect(app.flow.state()).toMatchObject({ atHome: 'no', page: 'review', location: null });
    await app.flow.save();
    expect(app.flow.state().stage).toBe('saved');
    expect(await said(app)).toEqual({
      ...{ location: { reason: 'met_elsewhere' }, flags: [], atHome: 'no' },
    });
    expect(app.phoneLocation.wanted).toEqual([]);
  });
});

describe('a district that wants a reading, and there is none', () => {
  const REASONS: readonly WhyNone[] = ['no_signal_indoors', 'permission_refused', 'entered_later'];

  it.each(REASONS)('asks why, and saves with %s and the flag', async (why) => {
    const app = await atReview('required');
    const { flow, store } = app;
    await flow.save();
    expect(flow.state()).toMatchObject({ stage: 'form', isAskedWhy: true, trouble: null });
    // Nothing is chosen in advance, and no other tap goes past the question.
    expect(flow.state().location).toEqual({ rule: 'required', reading: null, state: 'none' });
    await flow.save();
    await flow.save([]);
    expect(await store.listRecords()).toEqual([]);
    expect(flow.state().isAskedWhy).toBe(true);
    expect(app.phoneLocation.listeners).toBe(0);

    await flow.save([], why);
    expect(flow.state().stage).toBe('saved');
    expect(await said(app)).toEqual({
      ...{ location: { reason: why }, flags: ['location_missing'], atHome: 'yes' },
    });
  });

  it('asks last of all, and the record has the flags of everything that was asked', async () => {
    const app = await atReview('required', new PhoneFolder(), true, familyOf(16));
    const { flow, store } = app;
    const { recordId } = await store.createDraft(1, 'meeting');
    await store.putAnswer(recordId, null, 'mobile', '0000000002');
    // The number is changed to that of the other household, and Next has not looked for it.
    flow.change('household', 'mobile');
    flow.answer('mobile', '0000000002');
    flow.back();
    await quiet();
    await flow.save();
    expect(flow.state()).toMatchObject({ stage: 'duplicate', soft: [], isAskedWhy: false });
    await flow.passDuplicate();
    const { soft, isAskedWhy } = flow.state();
    expect([soft.map(({ code }) => code), isAskedWhy]).toEqual([['family_over_15'], false]);
    await flow.save(soft);
    expect(flow.state()).toMatchObject({ stage: 'form', soft: [], isAskedWhy: true });
    await flow.save([], 'entered_later');
    expect((await said(app)).flags).toEqual([
      'family_over_15',
      'location_missing',
      'mobile_on_phone',
    ]);
  });

  it('loses nothing where the member goes back from the question', async () => {
    const app = await atReview('required');
    const { flow, store } = app;
    const before = flow.state();
    await flow.save();
    flow.back();
    await quiet();
    const { location, ...after } = flow.state();
    expect(after).toMatchObject({ stage: 'form', page: 'review', isAskedWhy: false });
    expect(after.answers).toEqual(before.answers);
    expect(after.persons).toEqual(before.persons);
    expect(location).toEqual({ rule: 'required', reading: null, state: 'none' });
    expect(await store.listDrafts()).toHaveLength(1);
    // It is asked again, and only then.
    await flow.save();
    expect(flow.state().isAskedWhy).toBe(true);
  });

  it('asks no more when the phone finds itself after all', async () => {
    const app = await atReview('required');
    const { flow } = app;
    await flow.save();
    flow.lookAgain();
    await quiet();
    expect(flow.state()).toMatchObject({ isAskedWhy: true, location: { state: 'trying' } });
    expect(flow.secondsLeft()).toBe(TRY_SECONDS);
    await give(app, 35);
    expect(flow.state()).toMatchObject({ stage: 'form', isAskedWhy: false });
    await flow.save();
    expect(await said(app)).toMatchObject({ location: READING, flags: [] });
  });

  it('saves with the reason while the phone still looks again', async () => {
    const app = await atReview('required');
    const { flow } = app;
    await flow.save();
    flow.lookAgain();
    await quiet();
    await flow.save([], 'no_signal_indoors');
    expect(await said(app)).toMatchObject({ location: { reason: 'no_signal_indoors' } });
    expect(app.phoneLocation.listeners).toBe(0);
  });

  it('asks once, also where the phone is full and Save is tried again', async () => {
    const phone = new PhoneFolder();
    const app = await atReview('required', phone);
    const { flow } = app;
    await flow.save();
    phone.fault = failing(/INSERT INTO revision/, 13);
    await flow.save([], 'permission_refused');
    expect(flow.state()).toMatchObject({
      stage: 'form',
      isAskedWhy: false,
      trouble: { at: 'save', isFull: true },
    });
    await quiet();
    phone.fault = () => undefined;
    await flow.tryAgain();
    expect(flow.state().stage).toBe('saved');
    expect(await said(app)).toEqual({
      ...{ location: { reason: 'permission_refused' }, flags: ['location_missing'] },
      atHome: 'yes',
    });
    expect(app.phoneLocation.listeners).toBe(0);
  });
});

describe('a draft that cannot hold the location', () => {
  it('is no trouble of the member, and the household is saved with the reading', async () => {
    const phone = new PhoneFolder();
    const app = await atReview('try', phone);
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((how) =>
      jest.spyOn(console, how).mockImplementation(() => undefined),
    );
    phone.fault = failing(/UPDATE draft/, 13);
    await give(app, 35);
    expect(app.flow.state()).toMatchObject({ trouble: null, location: { reading: READING } });
    phone.fault = () => undefined;
    await app.flow.save();
    expect(await said(app)).toMatchObject({ location: READING });
    for (const spy of spies) {
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    }
  });
});

describe('the change of a saved household', () => {
  it.each([
    ['', READING],
    [', also where that one has none', null],
  ])('keeps where that one is%s: the member may be anywhere now', async (_also, reading) => {
    const phone = new PhoneFolder();
    const app = await atReview('try', phone);
    if (reading !== null) await give(app, reading.accuracy_m);
    await app.flow.close();
    // The change has the location of the revision that it changes (S16).
    const { member } = await openStoreOn(phone);
    await copyAsChange(member, 'c0c0c0c0-0000-4000-8000-000000000001');
    const { flow, world, phoneLocation } = await appOn(phone);
    world.rules = new Map([[STATE_ID, 'required']]);
    await flow.start();
    await flow.resume('c0c0c0c0-0000-4000-8000-000000000001');
    flow.lookAgain();
    flow.inFront(false);
    flow.inFront(true);
    await quiet();
    expect(flow.state()).toMatchObject({ page: 'review', location: { reading } });
    expect(phoneLocation.wanted).toEqual([]);
  });
});
