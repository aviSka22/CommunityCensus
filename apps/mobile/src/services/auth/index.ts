import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { currentLanguage } from '@/i18n';
import { createClient } from '@/network/client';
import { firstRun } from '@/storage/first-run';
import { keyStore } from '@/storage/key-store';

import { readAppInfo } from '../app-info';

import { createAuth, type Auth, type AuthState } from './auth';

export type { Asked, AuthState, SignedIn } from './auth';
export { tenDigits } from './mobile';

const app = readAppInfo();
const platform = Platform.OS === 'ios' ? 'ios' : 'android';
const osVersion = Device.osVersion ?? '';

/** The census server, for every service that asks it something. */
export const server = createClient({
  baseUrl: app.apiBaseUrl,
  appVersion: app.version,
  appBuild: app.buildNumber,
  platform,
  osVersion,
  credentials: {
    installId: () => auth.installId(),
    accessToken: () => auth.accessToken(),
    renew: (refused) => auth.renew(refused),
  },
  newKey: () => Crypto.randomUUID(),
  // Looked up at each request: the development tools put their own in its place.
  fetch: (...request) => globalThis.fetch(...request),
});

export const auth: Auth = createAuth({
  server,
  keys: keyStore,
  firstRun,
  newId: () => Crypto.randomUUID(),
  now: () => Date.now(),
  language: currentLanguage,
  phone: { platform, osVersion, model: Device.modelName ?? '' },
});

/** Who is signed in, followed: the caller draws again when it changes. */
export function useAuth(): AuthState {
  return useSyncExternalStore(auth.subscribe, auth.state, auth.state);
}
