/** @jest-environment node */
import { Directory, File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';

import { expoFiles, firstRun, phoneKeys } from './index';

jest.mock('../../../modules/backup-exclusion', () => ({ excludeFromBackup: jest.fn() }));
jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'after first unlock, this device only',
  getItemAsync: jest.fn(() => Promise.resolve('held')),
  setItemAsync: jest.fn(() => Promise.resolve()),
}));
const { excludeFromBackup } = jest.requireMock<{ excludeFromBackup: jest.Mock }>(
  '../../../modules/backup-exclusion',
);

/** Nothing else: no `requireAuthentication`, so no fingerprint is tied to a key. */
const OPTIONS = { keychainAccessible: 'after first unlock, this device only' };

it('reads and writes the key store after the first unlock, on this device only', async () => {
  await phoneKeys.set('dbkey.anna', 'x');
  expect(await phoneKeys.get('dbkey.anna')).toBe('held');
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith('dbkey.anna', 'x', OPTIONS);
  expect(SecureStore.getItemAsync).toHaveBeenCalledWith('dbkey.anna', OPTIONS);
});

it('keeps the folder out of the backup before it holds anything', () => {
  expoFiles.prepare();
  expect(excludeFromBackup.mock.calls).toEqual([[new Directory(Paths.document, 'census-db').uri]]);
  expect(expoFiles.names()).toEqual([]);
});

it('marks the first run beside the database, once', () => {
  expect(firstRun.isMarked()).toBe(false);
  firstRun.mark();
  firstRun.mark();
  expect(firstRun.isMarked()).toBe(true);
  expect(new File(Paths.document, 'census-db/first-run').exists).toBe(true);
});

it('renames and copies without ever writing over a file', async () => {
  expoFiles.create('one');
  expoFiles.create('two');
  expect(() => expoFiles.rename('one', 'two')).toThrow();
  await expect(expoFiles.copy('one', 'two')).rejects.toThrow();
  expoFiles.rename('one', 'three');
  await expoFiles.copy('three', 'four');
  expect([...expoFiles.names()].sort()).toEqual(['first-run', 'four', 'three', 'two']);
  // The library's stand-in for tests makes one up from the name.
  expect(expoFiles.checksum('four')).toMatch(/^[0-9a-f]{32}$/);
  expoFiles.remove('four');
  expect(expoFiles.names()).not.toContain('four');
});
