import * as Crypto from 'expo-crypto';

import type { Clock, Random, Sha256 } from '../ports';

export const expoClock: Clock = { now: () => new Date() };

export const expoRandom: Random = {
  uuid: () => Crypto.randomUUID(),
  bytes: (count) => Crypto.getRandomBytes(count),
};

export const expoSha256: Sha256 = async (bytes) =>
  // A copy: the module takes an array that owns its memory.
  new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, new Uint8Array(bytes)));
