/** @jest-environment node */
import { chainOf } from '@/services/places/testing';
import { PhoneFolder } from '@/storage/node/phone';

import { appOn, familyOf, fillUpTo, HERE, openNewest, problemsOf, quiet, THERE } from './testing';

const FAMILY = familyOf(1);
/** Another district, taluk or hobli. A village is still to be chosen in each. */
const WIDER = chainOf(THERE).slice(0, 3);

describe.each(WIDER.map((place) => [place.level, place] as const))(
  'where another %s was chosen and no village in it',
  (_level, wider) => {
    it('there is no place after the app was away either', async () => {
      const phone = new PhoneFolder();
      const app = await appOn(phone);
      await fillUpTo(app, 'review', FAMILY);
      // The village was the wrong one. The member is called away on the way to the right one.
      app.flow.change('place', 'place');
      expect(app.flow.state().place).toBe(HERE);
      app.flow.choosePlace(wider);
      await quiet();
      expect(app.flow.state().place).toBe(wider);
      expect(await app.store.listDrafts()).toMatchObject([{ place: null }]);

      const { flow, store } = await appOn(phone);
      await openNewest(flow);
      expect(flow.state()).toMatchObject({ page: 'review', place: null });
      await flow.save();
      expect(await store.listRecords()).toEqual([]);
      expect(flow.state().page).toBe('place');
      expect(problemsOf(flow)).toEqual([['place', null, 'mandatory_missing']]);
    });

    it('Review has no place, now or when it is opened again', async () => {
      const app = await appOn(new PhoneFolder());
      const { flow, store } = app;
      await fillUpTo(app, 'review', FAMILY);
      flow.change('place', 'place');
      flow.choosePlace(wider);
      flow.back();
      await quiet();
      expect(flow.state()).toMatchObject({ page: 'review', place: wider });
      await flow.save();
      expect(flow.state()).toMatchObject({ page: 'place', place: wider });
      await flow.close();
      await openNewest(flow);
      expect(flow.state()).toMatchObject({ page: 'review', place: null });
      await flow.save();
      expect(await store.listRecords()).toEqual([]);
      expect(flow.state()).toMatchObject({ page: 'place', place: null });
    });

    it('the place of the last household does not take its place behind that page', async () => {
      const phone = new PhoneFolder();
      const app = await appOn(phone);
      await fillUpTo(app, 'review', FAMILY);
      await app.flow.save();
      await app.flow.startNew();
      await fillUpTo(app, 'review', FAMILY);
      app.flow.change('place', 'place');
      app.flow.choosePlace(wider);
      await quiet();

      const { flow, store } = await appOn(phone);
      await openNewest(flow);
      expect(flow.state()).toMatchObject({ page: 'review', place: null, isPlaceGone: false });
      await flow.save();
      expect(await store.listRecords()).toHaveLength(1);
      expect(flow.state()).toMatchObject({ page: 'place', place: null });
      expect(problemsOf(flow)).toEqual([['place', null, 'mandatory_missing']]);
    });

    it('the place of the last household is offered again on the way to its page alone', async () => {
      const phone = new PhoneFolder();
      const app = await appOn(phone);
      await fillUpTo(app, 'review', FAMILY);
      await app.flow.save();
      await app.flow.startNew();
      await fillUpTo(app, 'place', FAMILY);
      app.flow.choosePlace(wider);
      await quiet();

      const { flow, store } = await appOn(phone);
      await openNewest(flow);
      expect(flow.state()).toMatchObject({ page: 'place', place: HERE });
      // It is offered, and stands in no draft before the member goes on from it.
      expect(await store.listDrafts()).toMatchObject([{ place: null }]);
    });
  },
);
