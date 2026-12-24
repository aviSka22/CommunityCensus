import { readPhoneFacts } from './phone-facts';

const mockTrouble = () => new Error('The phone does not say.');
jest.mock('expo-constants', () =>
  jest.requireActual<typeof import('@/dev/phone-edges')>('@/dev/phone-edges').constants(),
);
jest.mock('expo-device', () => ({
  ...{ osVersion: null, modelName: null },
  isRootedExperimentalAsync: () => Promise.reject(mockTrouble()),
}));
jest.mock('@/storage/expo', () => ({
  expoStorage: { open: () => Promise.reject(mockTrouble()) },
  expoFiles: {
    freeBytes: () => {
      throw mockTrouble();
    },
  },
}));

it('a phone that can say nothing of itself keeps no check-in back', async () => {
  expect(await readPhoneFacts()).toMatchObject({
    ...{ os_version: '', model: '', cipher_version: '', rooted: null, free_space_mb: null },
  });
});
