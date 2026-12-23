/** @jest-environment node */
import { PhoneFolder } from '@/storage/node/phone';

import {
  appOn,
  familyOf,
  fillUpTo,
  HERE,
  lastSaved,
  openNewest,
  problemsOf,
  quiet,
} from './testing';

const FAMILY = familyOf(1);

it('a place that is half chosen is no place after the app was away either', async () => {
  const phone = new PhoneFolder();
  const app = await appOn(phone);
  await fillUpTo(app, 'review', FAMILY);
  // The village was the wrong one. Another taluk is chosen, and then the member is called away.
  app.flow.change('place', 'place');
  app.flow.choosePlace(null);
  await quiet();
  expect(app.flow.state().place).toBeNull();

  const { flow, store } = await appOn(phone);
  await openNewest(flow);
  expect(flow.state()).toMatchObject({ page: 'review', place: null });
  await flow.save();
  expect(await store.listRecords()).toEqual([]);
  expect(flow.state().page).toBe('place');
  expect(problemsOf(flow)).toEqual([['place', null, 'mandatory_missing']]);
});

it('a place that is half chosen when Review is left is no place when it is opened again', async () => {
  const app = await appOn(new PhoneFolder());
  const { flow, store } = app;
  await fillUpTo(app, 'review', FAMILY);
  flow.change('place', 'place');
  flow.choosePlace(null);
  flow.back();
  await quiet();
  expect(flow.state()).toMatchObject({ page: 'review', place: null });
  await flow.close();
  await openNewest(flow);
  await flow.save();
  const placeOfRecord =
    (await store.listRecords()).length === 0 ? null : (await lastSaved(store)).place;
  expect(placeOfRecord).not.toEqual(HERE);
  expect(flow.state()).toMatchObject({ page: 'place', place: null });
});
