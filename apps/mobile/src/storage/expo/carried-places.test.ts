/** @jest-environment node */
import { File, Paths } from 'expo-file-system';
import { importDatabaseFromAssetAsync } from 'expo-sqlite';
import { AssetRegistry, type PackagerAsset } from 'react-native';

import { carriedPlaces } from './carried-places';

/** The number under which React Native knows the file, once Metro has packed it into the app. */
const ASSET = 7;
const HASH = '0123456789abcdef';
jest.mock('../../../assets/places/places.db', () => ({ __esModule: true, default: 7 }));
jest.spyOn(AssetRegistry, 'getAssetByID').mockImplementation((id) => {
  return { hash: id === ASSET ? HASH : 'of another file' } as PackagerAsset;
});
jest.mock('expo-sqlite', () => ({ importDatabaseFromAssetAsync: jest.fn() }));
jest.mock('../../../modules/backup-exclusion', () => ({ excludeFromBackup: jest.fn() }));
const bring = jest.mocked(importDatabaseFromAssetAsync);

/** What Android's library leaves behind, and what is no business of the places. */
const inCache = () => new File(Paths.cache, `ExponentAsset-${HASH}.db`);
const another = () => new File(Paths.cache, 'ExponentAsset-fedcba9876543210.ttf');

beforeEach(() => {
  bring.mockReset().mockImplementation(() => {
    inCache().create();
    return Promise.resolve();
  });
});

it('is known by its content, so that another build brings another one', () => {
  expect(carriedPlaces.mark).toBe(HASH);
});

it('goes into the folder of the databases, and leaves nothing in the cache', async () => {
  another().create();
  await carriedPlaces.copyTo('places.new.db');
  expect(bring.mock.calls).toEqual([
    ['places.new.db', { assetId: ASSET }, expect.stringMatching(/\/census-db\/?$/)],
  ]);
  expect(inCache().exists).toBe(false);
  expect(another().exists).toBe(true);
});

it('leaves nothing in the cache of a full phone either, and says that it failed', async () => {
  bring.mockImplementation(() => {
    inCache().create();
    return Promise.reject(new Error('No space left on device'));
  });
  await expect(carriedPlaces.copyTo('places.new.db')).rejects.toThrow('No space left');
  expect(inCache().exists).toBe(false);
});

it('looks for nothing in the cache where the library put nothing there', async () => {
  bring.mockResolvedValue(undefined);
  await expect(carriedPlaces.copyTo('places.new.db')).resolves.toBeUndefined();
});
