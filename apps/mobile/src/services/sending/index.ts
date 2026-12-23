import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { readReceiptKeys } from '@/services/app-info';
import { auth, server, useAuth } from '@/services/auth';
import { localStore } from '@/services/local-store';
import { trustedKeys } from '@/services/sync/keys';
import { createSender, type Run } from '@/services/sync/sender';
import { createTransport } from '@/services/sync/transport';
import { createTriggers, recordsIn } from '@/services/sync/triggers';

import { progressOf, type Progress } from './progress';

export type { Progress } from './progress';
export type { Run } from '@/services/sync/sender';

/** The app's one sender. `sending` below starts it, and nothing else does. */
export const sender = createSender({
  recordsOf: recordsIn(localStore),
  transport: createTransport({ server, credentialOf: auth.uploadCredential }),
  keys: trustedKeys(readReceiptKeys()),
});

/** What starts it. */
export const sending = createTriggers({
  sender,
  open: localStore,
  onFront(listener) {
    const heard = AppState.addEventListener('change', (state) => {
      if (state === 'active') listener();
    });
    return () => heard.remove();
  },
});

/** The newest run that is over, whoever started it. For the self-check screen of the test builds. */
export const lastRun = (): Run | null => sender.state().last;

/** How the sending goes for who is signed in, followed. */
export function useSending(): Progress {
  const { memberId } = useAuth();
  const state = useSyncExternalStore(sender.subscribe, sender.state, sender.state);
  return progressOf(state, memberId);
}
