import * as SecureStore from 'expo-secure-store';

import type { KeyStore } from '../ports';

/** Readable after the first unlock since the phone started, and never moved to another phone. */
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

export const expoKeyStore: KeyStore = {
  get: (name) => SecureStore.getItemAsync(name, OPTIONS),
  set: (name, value) => SecureStore.setItemAsync(name, value, OPTIONS),
};
