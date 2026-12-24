/** @jest-environment node */
import { STATE_ID } from '@/services/location/rule';
import { BINA } from '@/services/record-store/testing';
import type { LocationRule } from '@/services/record-store/types';
import { PhoneFolder } from '@/storage/node/phone';

import { appOn, familyOf, fillUpTo, lastSaved, quiet, type App } from './testing';

const FAMILY = familyOf(1);

/** An app that was never opened before on this phone, where the state has this rule. */
async function newApp(rule: LocationRule = 'try', phone = new PhoneFolder()) {
  const app = await appOn(phone);
  app.world.rules = new Map([[STATE_ID, rule]]);
  app.phoneLocation.isAsked = false;
  return app;
}
const asked = ({ phoneLocation: { wanted } }: App) => wanted.filter((what) => what === 'ask');

describe('why the app asks for the location', () => {
  it('stands before the first form, and the system asks after it, once', async () => {
    const app = await newApp();
    const { flow, store } = app;
    await flow.start();
    expect(flow.state()).toMatchObject({ stage: 'explaining', definition: null });
    expect(asked(app)).toEqual([]);
    expect(await store.listDrafts()).toEqual([]);

    await flow.askLocation();
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'meeting' });
    expect(asked(app)).toEqual(['ask']);
    await fillUpTo(app, 'review', FAMILY);
    await flow.save();
    await flow.startNew();
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'meeting' });
    expect(asked(app)).toEqual(['ask']);
  });

  it('is asked nobody who refused again, and three households are saved', async () => {
    const app = await newApp();
    const { flow, store, phoneLocation } = app;
    phoneLocation.allows = false;
    await flow.start();
    await flow.askLocation();
    for (let household = 0; household < 3; household += 1) {
      await fillUpTo(app, 'review', FAMILY);
      await flow.save();
      expect(flow.state().stage).toBe('saved');
      expect((await lastSaved(store)).location).toEqual({ reason: 'permission_refused' });
    }
    expect(await store.listRecords()).toHaveLength(3);
    expect(phoneLocation.wanted).toEqual(['ask', 'isAllowed', 'isAllowed', 'isAllowed']);
  });

  it('is not shown where nobody looks, and only once somebody does', async () => {
    const app = await newApp('off');
    const { flow, world } = app;
    await fillUpTo(app, 'review', FAMILY);
    await flow.save();
    expect(app.phoneLocation.wanted).toEqual([]);
    world.rules.set('a district', 'try');
    await flow.startNew();
    expect(flow.state().stage).toBe('explaining');
  });

  it('leads on to what was asked for: the unfinished household, or a new one', async () => {
    const phone = new PhoneFolder();
    const before = await appOn(phone);
    await fillUpTo(before, 'household', FAMILY);
    await before.flow.close();
    const { recordId } = (await before.store.listDrafts())[0]!;

    const app = await newApp('try', phone);
    await app.flow.start();
    await app.flow.askLocation();
    expect(app.flow.state()).toMatchObject({ stage: 'choose', drafts: [{ id: recordId }] });
    app.phoneLocation.isAsked = false;
    await app.flow.resume(recordId);
    expect(app.flow.state().stage).toBe('explaining');
    await app.flow.askLocation();
    expect(app.flow.state()).toMatchObject({ stage: 'form', page: 'household' });
    await app.flow.close();
    app.phoneLocation.isAsked = false;
    await app.flow.startNew();
    await app.flow.askLocation();
    expect(app.flow.state()).toMatchObject({ stage: 'form', page: 'meeting' });
    expect(await app.store.listDrafts()).toHaveLength(2);
  });

  it('leads home when the member goes back, and is there again the next time', async () => {
    const app = await newApp();
    const { flow, store } = app;
    await flow.start();
    flow.back();
    await quiet();
    expect(flow.state().stage).toBe('closed');
    await flow.askLocation();
    expect(flow.state().stage).toBe('closed');
    expect(app.phoneLocation.wanted).toEqual([]);
    expect(await store.listDrafts()).toEqual([]);
    await flow.start();
    expect(flow.state().stage).toBe('explaining');
  });

  it('opens one form, also after two taps, and where the phone cannot ask', async () => {
    const app = await newApp();
    const { flow, store, phoneLocation } = app;
    let answer = () => undefined as void;
    phoneLocation.ready = () => new Promise((resolve) => (answer = resolve));
    await flow.start();
    const [first, second] = [flow.askLocation(), flow.askLocation()];
    flow.back();
    await second;
    // The question still stands there.
    expect(flow.state().stage).toBe('explaining');
    answer();
    await first;
    expect(flow.state().stage).toBe('form');
    expect(await store.listDrafts()).toHaveLength(1);
    expect(asked(app)).toEqual(['ask']);
    await flow.close();

    phoneLocation.isAsked = false;
    phoneLocation.ready = () => Promise.reject(new Error('no location on this phone'));
    await flow.start();
    await flow.askLocation();
    expect(flow.state().stage).toBe('form');
  });

  it('opens nothing for the member before when somebody else signs in meanwhile', async () => {
    const phone = new PhoneFolder();
    const app = await newApp('try', phone);
    const { flow, world, phoneLocation } = app;
    let answer = () => undefined as void;
    phoneLocation.ready = () => new Promise((resolve) => (answer = resolve));
    await flow.start();
    const asking = flow.askLocation();
    const { store: bina } = await appOn(phone, BINA);
    world.store = bina;
    flow.followMember();
    expect(flow.state().stage).toBe('closed');
    answer();
    await asking;
    expect(flow.state().stage).toBe('closed');
    expect(await bina.listDrafts()).toEqual([]);
  });
});
