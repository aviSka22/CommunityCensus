import { toHex } from './hex';
import type { KeyStore, Random } from './ports';

const TRIES = 3;
const BETWEEN_TRIES_MS = 300;
const KEY_BYTES = 32;

/** The key store answers with an error. It says nothing about whether a key is there. */
export class KeyStoreSilent extends Error {
  constructor() {
    super('The key store does not answer.');
    this.name = 'KeyStoreSilent';
  }
}

/** The key store answers at once or not at all. Sending waits no longer for it. */
export const KEY_STORE_LIMIT_MS = 10_000;

/** For sending alone, which must not stand still for a key store that never answers. */
export function inTime<T>(answer: Promise<T>): Promise<T> {
  return new Promise((done, fail) => {
    const timer = setTimeout(() => fail(new KeyStoreSilent()), KEY_STORE_LIMIT_MS);
    void answer.then(done, fail).finally(() => clearTimeout(timer));
  });
}

export type Wait = (milliseconds: number) => Promise<void>;

/** The same key store, asked three times before its error counts. */
export function askingThreeTimes(keys: KeyStore, wait: Wait): KeyStore {
  async function ask<T>(question: () => Promise<T>): Promise<T> {
    for (let left = TRIES - 1; ; left -= 1) {
      try {
        return await question();
      } catch {
        if (left === 0) throw new KeyStoreSilent();
        await wait(BETWEEN_TRIES_MS);
      }
    }
  }
  return {
    get: (name) => ask(() => keys.get(name)),
    set: (name, value) => ask(() => keys.set(name, value)),
  };
}

/** A later file has a key of its own, so that a fresh file never writes over an earlier key. */
const entryOf = (memberId: string, fileNo: number) =>
  fileNo === 1 ? `dbkey.${memberId}` : `dbkey.${memberId}.${fileNo}`;

export interface DatabaseKeys {
  /** In hexadecimal. Null only when the key store says that it is not there. */
  find(memberId: string, fileNo: number): Promise<string | null>;
  /** The key that is there, or a new one that the key store has shown it keeps. */
  findOrMake(memberId: string, fileNo: number): Promise<string>;
}

/** No key is ever written over or removed, not even one that an earlier installation left. */
export function createDatabaseKeys(keys: KeyStore, random: Random): DatabaseKeys {
  const find = (memberId: string, fileNo: number) => keys.get(entryOf(memberId, fileNo));
  return {
    find,
    async findOrMake(memberId, fileNo) {
      const there = await find(memberId, fileNo);
      if (there !== null) return there;
      const made = toHex(random.bytes(KEY_BYTES));
      await keys.set(entryOf(memberId, fileNo), made);
      if ((await find(memberId, fileNo)) !== made) throw new KeyStoreSilent();
      return made;
    },
  };
}
