import { initial } from './0001-initial';
import { syncAttempt } from './0002-sync-attempt';
import { forms } from './0003-forms';
import { drafts } from './0004-drafts';
import { recentPlaces } from './0005-recent-places';
import { locationAndKeys } from './0006-location-and-keys';
import { checkin } from './0007-checkin';
import type { Step } from './runner';

/** In order. A step that a phone may have run is never changed: a new one follows it. */
export const STEPS: readonly Step[] = [
  ...[initial, syncAttempt, forms, drafts, recentPlaces, locationAndKeys, checkin],
];

/** The structure of the phone's database that this build knows. Only a store build changes it. */
export const STRUCTURE_VERSION = 7;
