/** @jest-environment node */
import { File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';

import { firstRun } from './first-run';
import { keyStore } from './key-store';

jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'after first unlock, this device only',
  getItemAsync: jest.fn(() => Promise.resolve('held')),
  setItemAsync: jest.fn(() => Promise.resolve()),
}));

const OPTIONS = { keychainAccessible: 'after first unlock, this device only' };

it('reads and writes the key store after the first unlock, on this device only', async () => {
  await keyStore.set('install.id', 'x');
  expect(await keyStore.get('install.id')).toBe('held');
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith('install.id', 'x', OPTIONS);
  expect(SecureStore.getItemAsync).toHaveBeenCalledWith('install.id', OPTIONS);
});

it('marks the first run beside the database', () => {
  expect(firstRun.isMarked()).toBe(false);
  firstRun.mark();
  expect(firstRun.isMarked()).toBe(true);
  expect(new File(Paths.document, 'census-db/first-run').exists).toBe(true);
  firstRun.mark();
  expect(firstRun.isMarked()).toBe(true);
});
