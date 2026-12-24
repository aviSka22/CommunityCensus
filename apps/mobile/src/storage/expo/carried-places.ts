import { File, Paths } from 'expo-file-system';
import { importDatabaseFromAssetAsync } from 'expo-sqlite';
import { AssetRegistry } from 'react-native';

import assetId from '../../../assets/places/places.db';
import type { CarriedFile } from '../ports';

import { folder } from './folder';

/** Of the content of the file, as it was when the app was built. */
const hash = () => AssetRegistry.getAssetByID(assetId).hash;

/** The list of places that comes with the app. `tools/load-places/build-bundle` makes it. */
export const carriedPlaces: CarriedFile = {
  get mark() {
    return hash();
  },
  async copyTo(name) {
    try {
      await importDatabaseFromAssetAsync(name, { assetId }, folder().uri);
    } finally {
      // Android gives no path to a file of the app, so the library copies it into the cache first
      // and leaves it there: ten megabytes for nothing. An iPhone reads the app's own file.
      const inCache = new File(Paths.cache, `ExponentAsset-${hash()}.db`);
      if (inCache.exists) inCache.delete();
    }
  },
};
