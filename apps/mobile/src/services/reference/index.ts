import { server } from '@/services/auth';
import { localStore } from '@/services/local-store';
import { places } from '@/services/places/app-places';
import { engine } from '@/services/sending';
import { front } from '@/services/sync/adapters/front';

import { createFormsFetch, type Fetched } from './forms';
import { startOnOpen } from './on-open';
import { createPlacesFetch } from './places';

/** The versions of the form that this phone does not have yet. */
export const fetchForms = (): Promise<Fetched> => createFormsFetch({ server, open: localStore })();

/** The places that this phone does not have yet. */
export const fetchPlaces = (): Promise<Fetched> =>
  createPlacesFetch({ server, open: localStore, places })();

/**
 * What is asked of the server when a member's file has been opened, in this order. S17 takes them
 * all into the check-in.
 */
const FETCHES = [fetchForms, fetchPlaces];

/** The app's one start of these questions. It takes its parts when it is called, not before. */
export const reference = {
  /** From here on the server is asked by itself. Gives what ends that. */
  start: () =>
    startOnOpen({
      records: () => localStore.records(),
      engine,
      isInFront: front.isInFront,
      fetches: FETCHES,
    }),
};
