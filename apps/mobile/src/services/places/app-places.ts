import { expoFiles, expoStorage } from '@/storage/expo';
import { carriedPlaces } from '@/storage/expo/carried-places';

import { createPlaces } from './store';

/** The app's one list of places. Nothing is opened before somebody asks for a place. */
export const places = createPlaces({
  storage: expoStorage,
  files: expoFiles,
  carried: carriedPlaces,
});
