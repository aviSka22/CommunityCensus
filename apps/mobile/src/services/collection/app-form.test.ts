/** @jest-environment node */
import { AppState, type AppStateStatus } from 'react-native';

import type { FormDefinition } from '@/services/form-engine';
import { VERSION_1, VERSION_2 } from '@/services/form-engine/testing';
import type { FakeLocation } from '@/services/location/testing';
import type { RecordStore } from '@/services/record-store/store';
import { openStoreOn } from '@/services/record-store/testing';
import { PhoneFolder } from '@/storage/node/phone';

import { appForm } from './app-form';
import { familyOf, fillUpTo, HERE, quiet } from './testing';
import type { Forms } from './types';

/** The file of the member who is signed in. */
const mockFile = {
  records: (): RecordStore | null => null,
  forms: (): Forms => ({ versions: () => [], get: () => null, locationRules: () => new Map() }),
};
jest.mock('@/services/local-store', () => ({
  localStore: {
    records: () => mockFile.records(),
    forms: () => mockFile.forms(),
    subscribe: () => () => undefined,
  },
}));
jest.mock('@/storage/expo', () => ({
  expoClock: { now: () => new Date('2027-03-08T05:46:03Z') },
  expoFiles: { freeBytes: () => 1_000_000_000 },
  expoRandom: jest.requireActual<typeof import('@/storage/node')>('@/storage/node').nodeRandom,
}));
jest.mock('@/services/location/platform', () => {
  const { FakeLocation: Fake } = jest.requireActual<typeof import('@/services/location/testing')>(
    '@/services/location/testing',
  );
  return { phoneLocation: new Fake() };
});
const { phoneLocation } = jest.requireMock<{ phoneLocation: FakeLocation }>(
  '@/services/location/platform',
);

/** Told as the phone tells it: what the app's form listens with. */
const [[, toldOf] = []] = jest.mocked(AppState.addEventListener).mock.calls;

/** A member is signed in, whose file holds these versions, and no rule for the location yet. */
async function signIn(definitions: readonly FormDefinition[]) {
  const { store } = await openStoreOn(new PhoneFolder());
  const held = definitions.map((definition) => ({
    versionNo: definition.version_no,
    status: 'published' as const,
    startsAt: '2027-01-01T00:00:00Z',
    definition,
  }));
  mockFile.records = () => store;
  mockFile.forms = () => ({
    versions: () => held,
    get: (versionNo) => held.find((one) => one.versionNo === versionNo) ?? null,
    locationRules: () => new Map(),
  });
  return store;
}
afterEach(() => appForm.close());

it('begins a household on the version of the form that the file of the member holds', async () => {
  const store = await signIn([VERSION_1, VERSION_2]);
  await appForm.start();
  expect(appForm.state()).toMatchObject({ stage: 'form', definition: VERSION_2 });
  expect(await store.listDrafts()).toMatchObject([{ formVersion: 2 }]);
});

it('looks for where the household is only while the app is in front', async () => {
  await signIn([VERSION_1]);
  await fillUpTo({ flow: appForm }, 'place', familyOf(1));
  appForm.choosePlace(HERE);
  const listening = async (told?: AppStateStatus) => {
    if (told !== undefined) toldOf?.(told);
    await quiet();
    return phoneLocation.listeners;
  };
  expect(await listening()).toBe(1);
  // An iPhone says so while a question of the system stands over the form.
  expect(await listening('inactive')).toBe(1);
  expect(await listening('background')).toBe(0);
  expect(await listening('active')).toBe(1);
  await appForm.close();
  expect(await listening()).toBe(0);
});
