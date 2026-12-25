import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { readAppInfo } from '@/services/app-info';
import { localStore } from '@/services/local-store';
import { engine } from '@/services/sending';

import { createUpdateWatch, type UpdateNews } from './watch';

export { stopsNew, type UpdateStatus } from './decide';
export type { UpdateNews } from './watch';

const { buildNumber, storeUrl } = readAppInfo();

/** What this phone knows of newer apps. The check-in writes it down, and nothing here asks for it. */
export const updates = createUpdateWatch({
  records: () => localStore.records(),
  // A development build has no number.
  build: Number.parseInt(buildNumber) || 0,
  link: storeUrl,
  clock: { now: () => new Date() },
});

/** From here on it is looked at whenever it can have changed. Gives what ends that. */
export function startUpdates(): () => void {
  const look = () => void updates.look();
  const stops = [
    // Another member has notes of their own.
    localStore.subscribe(look),
    // The check-in belongs to a run (S17).
    engine.subscribe((event) => {
      if (event?.kind === 'run_finished') look();
    }),
  ];
  // A day has passed since the app was used last.
  const front = AppState.addEventListener('change', (state) => {
    if (state === 'active') look();
  });
  look();
  return () => {
    stops.forEach((stop) => stop());
    front.remove();
  };
}

/** The same, followed. */
export function useUpdates(): UpdateNews {
  return useSyncExternalStore(updates.subscribe, updates.state, updates.state);
}
