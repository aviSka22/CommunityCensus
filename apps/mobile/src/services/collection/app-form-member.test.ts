/** @jest-environment node */
import { VERSION_1 } from '@/services/form-engine/testing';
import type { RecordStore } from '@/services/record-store/store';
import { ANNA, BINA, openStoreOn } from '@/services/record-store/testing';
import { PhoneFolder } from '@/storage/node/phone';

import { appForm } from './app-form';
import { familyOf, fillPage, quiet } from './testing';

/** The one file that is open on the phone, and who is told when another one is. */
jest.mock('@/services/local-store', () => {
  const listeners = new Set<() => void>();
  let records: unknown = null;
  return {
    localStore: {
      records: () => records,
      forms: () => mockForms,
      subscribe: (listener: () => void) => (listeners.add(listener), () => undefined),
    },
    signIn(store: unknown) {
      records = store;
      listeners.forEach((listener) => listener());
    },
  };
});
jest.mock('@/storage/expo', () => ({
  expoClock: { now: () => new Date('2027-03-08T05:46:03Z') },
  expoFiles: { freeBytes: () => 1_000_000_000 },
  expoRandom: jest.requireActual<typeof import('@/storage/node')>('@/storage/node').nodeRandom,
}));
jest.mock('@/services/location/platform', () => {
  const { FakeLocation } = jest.requireActual<typeof import('@/services/location/testing')>(
    '@/services/location/testing',
  );
  return { phoneLocation: new FakeLocation() };
});
const held = {
  versionNo: 1,
  status: 'published' as const,
  startsAt: '2027-01-01T00:00:00Z',
  definition: VERSION_1,
};
const mockForms = { versions: () => [held], get: () => held, locationRules: () => new Map() };
const { signIn } = jest.requireMock<{ signIn: (store: RecordStore) => void }>(
  '@/services/local-store',
);

it('the form of a member is gone from the screen when another one signs in', async () => {
  const phone = new PhoneFolder();
  const { store } = await openStoreOn(phone, ANNA);
  signIn(store);
  await appForm.start();
  for (let page = 0; page < 4; page += 1) {
    fillPage(appForm, familyOf(1));
    await appForm.next();
  }
  expect(appForm.state()).toMatchObject({ page: 'members', persons: [{}] });

  signIn((await openStoreOn(phone, BINA)).store);
  await quiet();
  expect(appForm.state()).toMatchObject({ stage: 'closed', place: null, answers: {}, persons: [] });
  // It stays with the member whose it is.
  expect(await store.listDrafts()).toHaveLength(1);
});
