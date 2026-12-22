import { useSyncExternalStore } from 'react';

import { readAppInfo } from '@/services/app-info';
import { auth } from '@/services/auth';
import {
  expoClock,
  expoFiles,
  expoRandom,
  expoSha256,
  expoStorage,
  phoneKeys,
} from '@/storage/expo';
import { STEPS } from '@/storage/migrations/steps';

import { createLocalStore, type LocalStoreState } from './local-store';

export type { LocalStoreState, Protection } from './local-store';

const { buildNumber, version } = readAppInfo();

export const localStore = createLocalStore({
  storage: expoStorage,
  files: expoFiles,
  sha256: expoSha256,
  steps: STEPS,
  keys: phoneKeys,
  clock: expoClock,
  random: expoRandom,
  auth,
  // A development build has no number.
  app: { build: Number.parseInt(buildNumber) || 0, version },
});

/** What the first gate says, followed. */
export function useLocalStore(): LocalStoreState {
  return useSyncExternalStore(localStore.subscribe, localStore.state, localStore.state);
}
