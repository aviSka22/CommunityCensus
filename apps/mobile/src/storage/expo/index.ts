import { createFirstRun } from '../first-run';
import { askingThreeTimes } from '../key-manager';

import { expoFiles } from './folder';
import { expoKeyStore } from './key-store';

export { expoClock, expoRandom, expoSha256 } from './crypto';
export { expoFiles } from './folder';
export { expoKeyStore } from './key-store';
export { expoStorage } from './storage';

const wait = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

/** The key store as every service uses it: three tries before an error counts. */
export const phoneKeys = askingThreeTimes(expoKeyStore, wait);
export const firstRun = createFirstRun(expoFiles);
