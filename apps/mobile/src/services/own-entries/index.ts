import { useEffect, useSyncExternalStore } from 'react';

import { server } from '@/services/auth';
import { localStore } from '@/services/local-store';
import { isOffline } from '@/services/network-state';
import { places } from '@/services/places/app-places';
import { engine } from '@/services/sending';
import { phoneClock } from '@/services/sync/adapters/clock';

import { createOwnEntries, type OwnEntriesState } from './own-entries';

export type { OwnEntriesState, OwnEntry } from './own-entries';

const own = createOwnEntries({
  ...{ isOffline, clock: phoneClock },
  // Each is looked up when it is needed, as the parts of the app are put together in any order.
  server: { send: (method, route, request) => server.send(method, route, request) },
  places: { get: (id) => places.get(id) },
  open: { records: () => localStore.records(), keptWaiting: () => localStore.keptWaiting() },
});

/** The app's one list of what only the server has of the member's households. */
export const ownEntries = { ...own, start: () => own.start(engine) };

/** How many of them there are, as far as the server has said, followed. For the own count. */
export const useElsewhere = (): number =>
  useSyncExternalStore(ownEntries.subscribe, ownEntries.elsewhere, ownEntries.elsewhere);

/** The list of them, followed, and asked for while the page is in front and there is a network. */
export function useOwnEntries(isInFront: boolean, offline: boolean): OwnEntriesState {
  useEffect(() => {
    if (isInFront && !offline) void ownEntries.list();
  }, [isInFront, offline]);
  return useSyncExternalStore(ownEntries.subscribe, ownEntries.state, ownEntries.state);
}
