/** @jest-environment node */
import { placeOf } from '@/services/places/place';
import { chainOf } from '@/services/places/testing';
import type { PlaceRow } from '@/services/places/types';
import { openStoreOn } from '@/services/record-store/testing';
import { failing, PhoneFolder } from '@/storage/node/phone';

import {
  appOn,
  familyOf,
  fillUpTo,
  HERE,
  lastSaved,
  openNewest,
  problemsOf,
  quiet,
  THERE,
} from './testing';

const FAMILY = familyOf(1);
const RETIRED = { ...HERE, isRetired: true };
const [DISTRICT = HERE, TALUK = HERE, HOBLI = HERE] = chainOf(HERE);
const MISSING = [['place', null, 'mandatory_missing']];

it('a village that was retired is not offered to the next household, which begins in its hobli', async () => {
  const app = await appOn(new PhoneFolder());
  const { flow, store, world } = app;
  await fillUpTo(app, 'review', FAMILY);
  await flow.save();
  world.villages = [RETIRED, THERE];
  await flow.startNew();
  await fillUpTo(app, 'place', FAMILY);
  // This household was never in it, so nobody says that its place is gone.
  expect(flow.state()).toMatchObject({ place: HOBLI, isPlaceGone: false });
  await flow.next();
  expect(problemsOf(flow)).toEqual(MISSING);
  expect(await store.listDrafts()).toMatchObject([{ place: null }]);
});

describe.each([
  ['was retired', RETIRED, HOBLI],
  ['has left the list', HOBLI, HOBLI],
  ['has left the list with its hobli', TALUK, TALUK],
  ['has left the list with its taluk', DISTRICT, DISTRICT],
  ['has left the list with its district', THERE, null],
])('the village of an unfinished household that %s', (_how, still, left) => {
  /** The household was left at Review, and the list has changed since. */
  async function opened() {
    const phone = new PhoneFolder();
    const before = await appOn(phone);
    await fillUpTo(before, 'review', FAMILY);
    await before.flow.close();
    const app = await appOn(phone);
    app.world.villages = [still, THERE];
    await openNewest(app.flow);
    return { ...app, phone };
  }

  it('is seen by nobody and saved with nothing: another one is asked for', async () => {
    const { flow, store } = await opened();
    const gone = { place: left, isPlaceGone: true };
    expect(flow.state()).toMatchObject({ page: 'review', ...gone });
    await flow.save();
    expect(flow.state()).toMatchObject({ page: 'place', ...gone });
    expect(problemsOf(flow)).toEqual(MISSING);
    await flow.next();
    expect(flow.state()).toMatchObject({ page: 'place', ...gone });
    flow.back();
    await flow.save();
    expect(flow.state()).toMatchObject({ page: 'place', ...gone });
    expect(await store.listRecords()).toEqual([]);

    flow.choosePlace(THERE);
    expect(flow.state()).toMatchObject({ place: THERE, isPlaceGone: false, problems: [] });
    await flow.next();
    await flow.save();
    expect((await lastSaved(store)).place).toEqual(placeOf(THERE));
  });

  it('stays in the draft until then, and stands again where the list has it back', async () => {
    const { flow, store, phone } = await opened();
    await flow.save();
    await flow.close();
    expect(await store.listDrafts()).toMatchObject([{ place: placeOf(HERE) }]);

    const later = await appOn(phone);
    await openNewest(later.flow);
    expect(later.flow.state()).toMatchObject({ page: 'review', place: HERE, isPlaceGone: false });
    await later.flow.save();
    expect((await lastSaved(later.store)).place).toEqual(placeOf(HERE));
  });

  it('is gone from the draft once a part of another place is chosen', async () => {
    const { flow, store, phone } = await opened();
    const [, wider = THERE] = chainOf(THERE);
    flow.choosePlace(wider);
    await flow.close();
    expect(await store.listDrafts()).toMatchObject([{ place: null }]);
    const later = await appOn(phone);
    await openNewest(later.flow);
    // Nobody can choose the old one unseen, though the list has it back.
    expect(later.flow.state()).toMatchObject({ place: null, isPlaceGone: false });
    await later.flow.save();
    expect(await later.store.listRecords()).toEqual([]);
  });
});

it('the change of a saved household keeps the village that it names, as long as the list has it', async () => {
  const phone = new PhoneFolder();
  const before = await appOn(phone);
  await fillUpTo(before, 'review', FAMILY);
  await before.flow.close();
  // No screen of this build begins a change yet. It is a draft that names the revision before it.
  const { member } = await openStoreOn(phone);
  const others = 'form_version, step, answers, place, consent_at, created_at, updated_at, position';
  const change = 'c0c0c0c0-0000-4000-8000-000000000001';
  await member.database.write((transaction) =>
    transaction.run(
      `INSERT INTO draft (record_id, base_rev, ${others}) SELECT ?, 1, ${others} FROM draft`,
      change,
    ),
  );

  const { flow, world } = await appOn(phone);
  world.villages = [RETIRED, THERE];
  await flow.start();
  await flow.resume(change);
  expect(flow.state()).toMatchObject({ page: 'review', place: RETIRED, isPlaceGone: false });
  flow.change('place', 'place');
  await flow.next();
  expect(flow.state()).toMatchObject({ page: 'review', problems: [] });
  await flow.close();
  world.villages = [HOBLI, THERE];
  await flow.start();
  await flow.resume(change);
  expect(flow.state()).toMatchObject({ page: 'review', place: HOBLI, isPlaceGone: true });
});

describe('a list of places that cannot be opened', () => {
  it('keeps nobody from the pages before, and has the last place when it is tried again', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, world } = app;
    await fillUpTo(app, 'review', FAMILY);
    await flow.save();
    world.villages = null;
    await flow.startNew();
    const unread = { stage: 'form', place: null, isPlaceUnread: true, trouble: null };
    expect(flow.state()).toMatchObject({ ...unread, page: 'meeting' });
    await fillUpTo(app, 'place', FAMILY);
    await flow.tryAgain();
    expect(flow.state()).toMatchObject({ ...unread, page: 'place' });
    world.villages = [HERE, THERE];
    await flow.tryAgain();
    expect(flow.state()).toMatchObject({ page: 'place', place: HERE, isPlaceUnread: false });
    await flow.next();
    expect(flow.state().page).toBe('household');
  });

  it('takes the place of no unfinished household away, which is saved with it later', async () => {
    const phone = new PhoneFolder();
    const before = await appOn(phone);
    await fillUpTo(before, 'review', FAMILY);
    await before.flow.close();

    const { flow, store, world } = await appOn(phone);
    world.villages = null;
    await openNewest(flow);
    expect(flow.state()).toMatchObject({ page: 'review', place: null, isPlaceUnread: true });
    await flow.save();
    // There the page says that the list cannot be opened.
    expect(flow.state()).toMatchObject({ page: 'place', isPlaceUnread: true });
    expect(await store.listRecords()).toEqual([]);
    expect(await store.listDrafts()).toMatchObject([{ place: placeOf(HERE) }]);
    world.villages = [HERE, THERE];
    await flow.tryAgain();
    expect(flow.state()).toMatchObject({ page: 'place', place: HERE, problems: [] });
    await flow.next();
    await flow.save();
    expect((await lastSaved(store)).place).toEqual(placeOf(HERE));
  });

  it('keeps no old village behind a part of another place that is chosen', async () => {
    const phone = new PhoneFolder();
    const before = await appOn(phone);
    await fillUpTo(before, 'review', FAMILY);
    await before.flow.close();

    const { flow, store, world } = await appOn(phone);
    world.villages = null;
    await openNewest(flow);
    flow.choosePlace(TALUK);
    await quiet();
    expect(flow.state()).toMatchObject({ place: TALUK, isPlaceUnread: false });
    expect(await store.listDrafts()).toMatchObject([{ place: null }]);
  });

  it('names no village among the unfinished households, and each of them opens', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, world } = app;
    await fillUpTo(app, 'household', FAMILY);
    await flow.close();
    await flow.startNew();
    flow.meetAt('no');
    await flow.close();
    world.villages = null;
    await flow.start();
    const { stage, drafts } = flow.state();
    expect(stage).toBe('choose');
    expect(drafts.map(({ village }) => village)).toEqual([null, null]);
    await flow.resume(drafts[1]?.id ?? '');
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'household', trouble: null });
  });
});

describe('a place that is read again and comes late', () => {
  /**
   * Two unfinished households, one in each village, and a list that does not open. The first one is
   * open, its place is asked for once more, and the answer waits.
   */
  async function asked() {
    const phone = new PhoneFolder();
    const before = await appOn(phone);
    await before.flow.start();
    for (const village of [HERE, THERE]) {
      if (village === THERE) await before.flow.startNew();
      before.flow.choosePlace(village);
      await before.flow.close();
    }
    const { flow, store, world, places } = await appOn(phone);
    const drafts = await store.listDrafts();
    const idAt = ({ id }: PlaceRow) =>
      drafts.find(({ place }) => place?.village_id === id)?.recordId ?? '';
    world.villages = null;
    await flow.start();
    await flow.resume(idAt(HERE));
    let answer: (place: PlaceRow) => void = () => undefined;
    const waits = new Promise<PlaceRow>((resolve) => (answer = resolve));
    jest.spyOn(places, 'stillOffered').mockReturnValueOnce(waits);
    const isRead = flow.tryAgain();
    await quiet();
    expect(flow.state()).toMatchObject({ place: null, isPlaceUnread: true });
    return { flow, store, world, idAt, isRead, answer };
  }

  it('is never that of another household, which was opened meanwhile', async () => {
    const { flow, world, idAt, isRead, answer } = await asked();
    await flow.close();
    await flow.start();
    await flow.resume(idAt(THERE));
    answer(HERE);
    await isRead;
    expect(flow.state()).toMatchObject({ place: null, isPlaceUnread: true });
    world.villages = [HERE, THERE];
    await flow.tryAgain();
    expect(flow.state()).toMatchObject({ place: THERE, isPlaceUnread: false });
  });

  it('never takes the place of one that was chosen meanwhile', async () => {
    const { flow, store, isRead, answer } = await asked();
    flow.choosePlace(THERE);
    answer(HERE);
    await isRead;
    expect(flow.state()).toMatchObject({ place: THERE, isPlaceUnread: false });
    await flow.close();
    const kept = await store.listDrafts();
    expect(kept.map(({ place }) => place)).toEqual([placeOf(THERE), placeOf(THERE)]);
  });
});

describe('the top of the list of villages', () => {
  it('has the village of a household once that is saved, and not before', async () => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    const { flow, world } = app;
    await fillUpTo(app, 'review', FAMILY);
    phone.fault = failing(/INSERT|UPDATE|DELETE/, 13);
    await flow.save();
    expect(flow.state().trouble?.at).toBe('save');
    expect(world.noted).toEqual([]);
    phone.fault = () => undefined;
    await flow.tryAgain();
    expect(flow.state().stage).toBe('saved');
    expect(world.noted).toEqual([placeOf(HERE)]);
  });

  it('has none of a family that did not agree', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, world } = app;
    await fillUpTo(app, 'review', FAMILY);
    flow.change('consent', 'consent_count');
    flow.answer('consent_count', 'no');
    await flow.next();
    await flow.decline(HERE.id);
    expect(flow.state().isDeclined).toBe(true);
    expect(world.noted).toEqual([]);
  });
});
