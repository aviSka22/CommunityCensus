import { FakeServer } from '@/services/sync/testing';
import { createFirstRun } from '@/storage/first-run';
import { nodeRandom } from '@/storage/node';

import { Phone } from './phone';

/**
 * What the app's own modules touch of the phone, where a test runs those modules as they are put
 * together for the app: the build's constants with the keys of a server, and the storage. A test
 * names each: `jest.mock('@/storage/expo', () => jest.requireActual('@/dev/phone-edges').storage())`.
 */
export const census = new FakeServer();
export const phone = new Phone();

/** In place of `expo-constants`: the build believes the receipts of this server. */
export function constants() {
  const receiptKeys = [...census.keys].map(([key_id, bytes]) => ({
    key_id,
    public_key: Buffer.from(bytes).toString('base64'),
  }));
  const extra = { variant: 'preview', apiBaseUrl: 'https://census.example', receiptKeys };
  return { __esModule: true, default: { expoConfig: { extra } } };
}

/** In place of `storage/expo`. The app starts on the phone when this is asked for. */
export function storage() {
  const { files, storage: databases, sha256 } = phone.disk.parts();
  return {
    expoFiles: files,
    expoStorage: databases,
    expoSha256: sha256,
    expoRandom: nodeRandom,
    expoClock: { now: () => new Date() },
    firstRun: createFirstRun(files),
    phoneKeys: {
      get: (name: string) => Promise.resolve(phone.keys.get(name) ?? null),
      set: (name: string, value: string) => Promise.resolve(void phone.keys.set(name, value)),
    },
  };
}
