import * as SecureStore from 'expo-secure-store';

/**
 * The phone's secure key store. A read that fails throws, and is never the same as "not there":
 * who takes one for the other writes over what is still good.
 */
export interface KeyStore {
  get(name: string): Promise<string | null>;
  set(name: string, value: string): Promise<void>;
}

/** Readable after the first unlock since the phone started, and never moved to another phone. */
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

export const keyStore: KeyStore = {
  get: (name) => SecureStore.getItemAsync(name, OPTIONS),
  set: (name, value) => SecureStore.setItemAsync(name, value, OPTIONS),
};
