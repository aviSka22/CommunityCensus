import { getUptimeAsync } from 'expo-device';
import {
  authenticateAsync,
  cancelAuthenticate,
  getEnrolledLevelAsync,
  SecurityLevel,
  type LocalAuthenticationError,
} from 'expo-local-authentication';
import { Platform } from 'react-native';

import { phoneClock } from '@/services/sync/adapters/clock';

import { sinceProcessStart } from '../../../modules/process-start';

import type { LockClock, PhoneLock } from './app-lock';

/** The member closed the question or did not answer it, or the phone put something before it. */
const LEFT: readonly LocalAuthenticationError[] = [
  'app_cancel',
  'system_cancel',
  'timeout',
  'user_cancel',
  'user_fallback',
];

/**
 * The app's own phone. Its question takes a finger, a face or the screen lock, whichever the phone
 * offers: the app does not learn which it was, and keeps nothing of it (PA-36).
 */
export const phoneLock: PhoneLock = {
  isSet: async () => (await getEnrolledLevelAsync()) !== SecurityLevel.NONE,
  async ask({ words, cancel }) {
    // One that was lost with its answer would refuse every other. With none there it does nothing.
    if (Platform.OS === 'android') await cancelAuthenticate();
    const answer = await authenticateAsync({ promptMessage: words, cancelLabel: cancel });
    if (answer.success) return 'right';
    // An iPhone puts words of its own into some of its errors, so none of them goes any further.
    return LEFT.includes(answer.error) ? 'left' : 'failed';
  },
};

/**
 * The time of the engine stands still while an Android phone sleeps. After an hour of that, whoever
 * sets the clock of the phone back would find the places open. This one goes on.
 */
const elapsed = (): number =>
  (Platform.OS === 'android' ? sinceProcessStart() : null) ?? phoneClock.elapsed();

/** Also for a risky action, whose unlock counts for two minutes. */
export const lockClock: LockClock = { ...phoneClock, elapsed, sinceBoot: getUptimeAsync };
