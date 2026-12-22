import * as Crypto from 'expo-crypto';
import { getLoadedFonts } from 'expo-font';
import * as SecureStore from 'expo-secure-store';
import { openDatabaseAsync } from 'expo-sqlite';

import type { ToolchainParts } from './checks';

const KEY_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

export const phoneParts: ToolchainParts = {
  async readCipherVersion() {
    const database = await openDatabaseAsync(':memory:');
    try {
      const row = await database.getFirstAsync<{ cipher_version?: string }>(
        'PRAGMA cipher_version',
      );
      return row?.cipher_version ?? '';
    } finally {
      await database.closeAsync();
    }
  },
  async sha256(bytes) {
    const input = new Uint8Array(bytes);
    return new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, input));
  },
  keyStore: {
    set: (key, value) => SecureStore.setItemAsync(key, value, KEY_OPTIONS),
    get: (key) => SecureStore.getItemAsync(key, KEY_OPTIONS),
    remove: (key) => SecureStore.deleteItemAsync(key, KEY_OPTIONS),
  },
  fonts: getLoadedFonts,
};
