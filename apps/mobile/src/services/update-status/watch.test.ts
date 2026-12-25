/** @jest-environment node */
import type { RecordStore } from '@/services/record-store/store';
import { ANNA, BINA, openStoreOn } from '@/services/record-store/testing';
import type { OpenMember } from '@/storage/member-files';
import { PhoneFolder } from '@/storage/node/phone';
import { StorageError } from '@/storage/ports';

import { createUpdateWatch } from './watch';

const LINK = 'https://example.org/app';
const DAY_MS = 24 * 60 * 60 * 1000;
const START = Date.parse('2027-03-08T04:00:00Z');

/** What the check-in writes down (S17, S29). */
async function checkIn({ database }: OpenMember, said: Readonly<Record<string, string>>) {
  await database.write(async (transaction) => {
    for (const [key, value] of Object.entries(said)) {
      await transaction.run(
        'INSERT INTO phone_status (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
        ...[key, value],
      );
    }
  });
}

async function phoneOf(memberId = ANNA, phone = new PhoneFolder()) {
  const { member, store } = await openStoreOn(phone, memberId);
  return { phone, member, store };
}

/** An app of build 7 on this phone, whose clock and whose member the test changes. */
function watchOn(first: RecordStore) {
  const app = { now: START, store: first as RecordStore | null };
  const watch = createUpdateWatch({
    records: () => app.store,
    build: 7,
    link: LINK,
    clock: { now: () => new Date(app.now) },
  });
  return { app, watch };
}

it('says nothing on a phone that has heard nothing', async () => {
  const { store } = await phoneOf();
  const { watch } = watchOn(store);
  const heard = jest.fn();
  watch.subscribe(heard);
  expect(await watch.look()).toEqual({ status: { kind: 'none' }, link: LINK });
  expect(heard).not.toHaveBeenCalled();
});

it('counts 14 days from the first time that this phone heard, also over a restart', async () => {
  const { phone, member, store } = await phoneOf();
  await checkIn(member, { min_collect_build: '9', min_collect_now: 'false' });
  const first = watchOn(store);
  const heard = jest.fn();
  first.watch.subscribe(heard);
  expect((await first.watch.look()).status).toMatchObject({
    ...{ kind: 'required', stopsOn: '2027-03-22', isStopped: false, isNew: true },
  });
  expect(heard).toHaveBeenCalledTimes(1);
  await member.database.close();

  const again = await phoneOf(ANNA, phone);
  const { app, watch } = watchOn(again.store);
  for (const [days, isStopped] of [
    [13, false],
    [14, true],
  ] as const) {
    app.now = START + days * DAY_MS;
    expect((await watch.look()).status).toMatchObject({ stopsOn: '2027-03-22', isStopped });
  }
});

it('gives all of them to a phone whose clock was weeks behind when it heard', async () => {
  const { member, store } = await phoneOf();
  const { app, watch } = watchOn(store);
  await checkIn(member, { min_collect_build: '9', server_time: '2027-03-08T04:00:00.000000Z' });
  app.now = START - 20 * DAY_MS;
  await watch.look();
  app.now = START;
  expect((await watch.look()).status).toMatchObject({ stopsOn: '2027-03-22', isStopped: false });
});

it('says each thing until the member goes on, and not again', async () => {
  const { member, store } = await phoneOf();
  const { app, watch } = watchOn(store);
  const isNew = async () => {
    const { status } = await watch.look();
    return status.kind !== 'none' && status.isNew;
  };
  await checkIn(member, { latest_build: '8', latest_version: '1.4.0' });
  expect(await isNew()).toBe(true);
  expect(await isNew()).toBe(true);
  await watch.goOn();
  expect(watch.state().status).toMatchObject({ kind: 'available', isNew: false });
  expect(await isNew()).toBe(false);

  await checkIn(member, { min_collect_build: '8' });
  expect(await isNew()).toBe(true);
  await watch.goOn();
  expect(await isNew()).toBe(false);
  app.now = START + 14 * DAY_MS;
  expect(await isNew()).toBe(true);
  await watch.goOn();
  expect(await isNew()).toBe(false);

  // The minimum is taken back. The version that was gone past stays past, and a newer one is new.
  await checkIn(member, { min_collect_build: '0' });
  expect(await isNew()).toBe(false);
  await checkIn(member, { latest_build: '10' });
  expect(await isNew()).toBe(true);
});

it('leads to the store that the server names, and before that to the one of the build', async () => {
  const { member, store } = await phoneOf();
  const { watch } = watchOn(store);
  await checkIn(member, { latest_build: '8', store_url: '' });
  expect((await watch.look()).link).toBe(LINK);
  await checkIn(member, { store_url: 'https://store.example/census' });
  expect((await watch.look()).link).toBe('https://store.example/census');
});

it('stops nobody because of what another member of the phone has heard', async () => {
  const phone = new PhoneFolder();
  const anna = await phoneOf(ANNA, phone);
  const bina = await phoneOf(BINA, phone);
  await checkIn(anna.member, { min_collect_build: '9', min_collect_now: 'true' });
  const { app, watch } = watchOn(anna.store);
  expect((await watch.look()).status).toMatchObject({ isStopped: true });
  app.store = bina.store;
  expect((await watch.look()).status).toEqual({ kind: 'none' });
  app.store = null;
  expect((await watch.look()).status).toEqual({ kind: 'none' });
});

it('tells nobody what was still being read for the member before', async () => {
  const phone = new PhoneFolder();
  const anna = await phoneOf(ANNA, phone);
  const bina = await phoneOf(BINA, phone);
  await checkIn(anna.member, { min_collect_build: '9', min_collect_now: 'true' });
  const { app, watch } = watchOn(anna.store);
  app.store = {
    ...anna.store,
    async readStatus(keys) {
      const noted = await anna.store.readStatus(keys);
      app.store = bina.store;
      return noted;
    },
  };
  const heard = jest.fn();
  watch.subscribe(heard);
  expect((await watch.look()).status).toEqual({ kind: 'none' });
  expect(heard).not.toHaveBeenCalled();
});

it('keeps to what it knows where the phone cannot read, and lets the member go on', async () => {
  const { member, store } = await phoneOf();
  const { watch } = watchOn(store);
  await checkIn(member, { min_collect_build: '9' });
  await watch.look();
  jest.spyOn(store, 'readStatus').mockRejectedValue(new StorageError(10));
  expect((await watch.look()).status).toMatchObject({ kind: 'required', isNew: true });
  jest.spyOn(store, 'writeStatus').mockRejectedValue(new StorageError(10));
  await watch.goOn();
  expect(watch.state().status).toMatchObject({ kind: 'required', isNew: false });
});
