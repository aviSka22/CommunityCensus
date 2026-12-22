import { initial } from './0001-initial';
import { syncAttempt } from './0002-sync-attempt';
import type { Step } from './runner';

/** In order. A step that a phone may have run is never changed: a new one follows it. */
export const STEPS: readonly Step[] = [initial, syncAttempt];

/** The structure of the phone's database that this build knows. Only a store build changes it. */
export const STRUCTURE_VERSION = 2;
