import { appLock } from '@/services/app-lock';
import { auth, server } from '@/services/auth';
import { engine } from '@/services/sending';
import { phoneClock } from '@/services/sync/adapters/clock';
import { onContact } from '@/services/sync/contact';
import { expoRandom, expoSha256, phoneKeys } from '@/storage/expo';

import { createStepUp } from './step-up';

export { SignInFirst, type RiskyAction } from './step-up';

/** The app's one step-up. The root layout starts it, and `useConfirmation` goes through it. */
export const stepUp = createStepUp({
  server,
  keys: phoneKeys,
  auth,
  lock: appLock,
  clock: phoneClock,
  random: expoRandom,
  sha256: expoSha256,
  onContact: (act) => onContact(engine, act),
});
