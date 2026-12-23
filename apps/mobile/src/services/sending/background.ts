import { appOpen } from '@/services/app-open';
import { localStore } from '@/services/local-store';
import { defineBackground } from '@/services/sync/adapters/background';

import { sending } from './index';

/**
 * What a phone runs when it wakes the app for a moment. No screen is drawn then, and nothing else
 * has opened the file of the member. The entry of the app (`index.ts`) loads this module, so that it
 * is there before anything is asked for.
 */
defineBackground(async (budget) => {
  // Whoever opens the app later finds it running. That is no start to be timed.
  appOpen.passOver();
  const { protection } = localStore.state();
  if (protection === 'checking' || protection === 'no_answer') await localStore.check();
  await sending.inBackground(budget);
});
