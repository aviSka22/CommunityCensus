import { AppState } from 'react-native';

import { server } from '@/services/auth';
import { createOnlineCheck } from '@/services/duplicates/online-check';
import { localStore } from '@/services/local-store';
import { phoneLocation } from '@/services/location/platform';
import { isOffline } from '@/services/network-state';
import { ownEntries } from '@/services/own-entries';
import { places } from '@/services/places/app-places';
import { expoClock, expoFiles, expoRandom } from '@/storage/expo';

import { createCollection } from './flow';
import { createTiming } from './timing';

/**
 * The app's one form, for `CollectionProvider`. No screen takes it from here: it is given to them,
 * so that practice can give them another one (S20).
 */
export const appForm = createCollection({
  records: () => localStore.records(),
  ownBeside: () => localStore.keptWaiting() + ownEntries.elsewhere(),
  forms: () => localStore.forms(),
  freeBytes: () => expoFiles.freeBytes(),
  clock: expoClock,
  random: expoRandom,
  timing: createTiming(() => performance.now()),
  places,
  recentPlaces: () => localStore.recentPlaces(),
  location: phoneLocation,
  askOnline: createOnlineCheck({
    ...{ server, isOffline, open: localStore },
    ...{ clock: expoClock, random: expoRandom },
  }),
});

localStore.subscribe(appForm.followMember);
AppState.addEventListener('change', (state) => {
  // An iPhone says so while a question of the system stands over the form, which is still there.
  if (state !== 'inactive') appForm.inFront(state === 'active');
});
