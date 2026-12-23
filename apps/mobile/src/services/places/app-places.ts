import { localStore } from '@/services/local-store';
import { expoFiles, expoStorage } from '@/storage/expo';
import { carriedPlaces } from '@/storage/expo/carried-places';

import { createPlaceLists } from './recent';
import { createPlaces } from './store';

/** The app's one list of places. Nothing is opened before somebody asks for a place. */
export const places = createPlaces({
  storage: expoStorage,
  files: expoFiles,
  carried: carriedPlaces,
});

/** What the Place page offers from it, to whoever is signed in. */
export const placeLists = createPlaceLists(places, () => localStore.recentPlaces());
