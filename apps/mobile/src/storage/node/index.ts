import { createHash, randomBytes, randomUUID } from 'node:crypto';

import type { KeyStore, Random, Sha256 } from '../ports';

export { nodeFiles } from './files';
export { nodeStorage } from './storage';

export const nodeRandom: Random = {
  uuid: randomUUID,
  bytes: (count) => new Uint8Array(randomBytes(count)),
};

export const nodeSha256: Sha256 = (bytes) =>
  Promise.resolve(new Uint8Array(createHash('sha256').update(bytes).digest()));

/** A key store in memory. `entries` outlives the app, as a phone's does. */
export function memoryKeys(entries = new Map<string, string>()): KeyStore {
  return {
    get: (name) => Promise.resolve(entries.get(name) ?? null),
    set: (name, value) => Promise.resolve(void entries.set(name, value)),
  };
}
