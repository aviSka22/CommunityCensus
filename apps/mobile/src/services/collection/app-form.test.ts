/** @jest-environment node */
import { VERSION_1, VERSION_2 } from '@/services/form-engine/testing';
import type { RecordStore } from '@/services/record-store/store';
import { openStoreOn } from '@/services/record-store/testing';
import { PhoneFolder } from '@/storage/node/phone';

import { appForm } from './app-form';
import type { Forms } from './types';

/** The file of the member who is signed in. */
const mockFile = {
  records: (): RecordStore | null => null,
  forms: (): Forms => ({ versions: () => [], get: () => null }),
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

it('begins a household on the version of the form that the file of the member holds', async () => {
  const { store } = await openStoreOn(new PhoneFolder());
  const held = [VERSION_1, VERSION_2].map((definition) => ({
    versionNo: definition.version_no,
    status: 'published' as const,
    startsAt: '2027-01-01T00:00:00Z',
    definition,
  }));
  mockFile.records = () => store;
  mockFile.forms = () => ({
    versions: () => held,
    get: (versionNo) => held.find((one) => one.versionNo === versionNo) ?? null,
  });
  await appForm.start();
  expect(appForm.state()).toMatchObject({ stage: 'form', definition: VERSION_2 });
  expect(await store.listDrafts()).toMatchObject([{ formVersion: 2 }]);
});
