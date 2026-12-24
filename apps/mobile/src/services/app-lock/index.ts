import { useSyncExternalStore } from 'react';

import { auth } from '@/services/auth';
import { front } from '@/services/sync/adapters/front';
import { expoRandom, expoSha256, phoneKeys } from '@/storage/expo';

import { createAppLock } from './app-lock';
import { lockClock, phoneLock } from './platform';

export type { AppLock, PhoneAnswer, PhoneQuestion, PinAnswer, Standing } from './app-lock';

/** The app's one lock. The root layout starts it, and `Locked` stands before what it guards. */
export const appLock = createAppLock({
  keys: phoneKeys,
  auth,
  phone: phoneLock,
  clock: lockClock,
  front,
  random: expoRandom,
  sha256: expoSha256,
  // S25 brings the roles. Until then everybody's PIN has four digits.
  roles: () => [],
});

/** Whether the three places are open, followed. */
export const useIsUnlocked = (): boolean =>
  useSyncExternalStore(appLock.subscribe, appLock.isOpen, appLock.isOpen);

/** Whether the app is before somebody, followed. Behind another one it cannot ask for anything. */
export const useIsInFront = (): boolean =>
  useSyncExternalStore(front.onChange, front.isInFront, front.isInFront);
