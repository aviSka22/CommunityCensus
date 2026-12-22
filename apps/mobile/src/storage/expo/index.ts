import { withIndex } from '../device-index';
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
/** Asked after the index is open. A wrong yes would sign out whoever is signed in. */
export const firstRun = createFirstRun(withIndex(expoFiles));
