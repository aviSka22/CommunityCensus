import * as Crypto from 'expo-crypto';
import { useSyncExternalStore } from 'react';

import { readReceiptKeys } from '@/services/app-info';
import { auth, server, useAuth } from '@/services/auth';
import { localStore } from '@/services/local-store';
import { reference } from '@/services/reference';
import { registerBackground } from '@/services/sync/adapters/background';
import { phoneClock } from '@/services/sync/adapters/clock';
import { front } from '@/services/sync/adapters/front';
import { onNetwork } from '@/services/sync/adapters/network';
import { createCheckin } from '@/services/sync/checkin';
import { createEngine } from '@/services/sync/engine';
import type { SyncStatus } from '@/services/sync/events';
import { trustedKeys } from '@/services/sync/keys';
import type { Run } from '@/services/sync/sender';
import { createTransport } from '@/services/sync/transport';
import { createTriggers, type Triggers } from '@/services/sync/triggers';

import { readPhoneFacts } from './phone-facts';
import { progressOf, type Progress } from './progress';

export type { Progress } from './progress';
export type { SyncStatus } from '@/services/sync/events';
export type { Run } from '@/services/sync/sender';

const transport = createTransport({ server, credentialOf: auth.uploadCredential });
const keys = trustedKeys(readReceiptKeys());

/** The app's one engine. `sending` below and the background start it, and nothing else does. */
export const engine = createEngine({
  ...{ open: localStore, transport, keys, clock: phoneClock },
  chance: Math.random,
  serverTime: auth.serverTime,
  afterBatches: createCheckin({
    ...{ open: localStore, transport, keys, now: phoneClock.now },
    ...{ facts: readPhoneFacts, reference, newId: () => Crypto.randomUUID() },
  }),
});

const triggers = createTriggers({ engine, open: localStore, front, onNetwork });

/** What starts it. */
export const sending: Triggers = {
  ...triggers,
  start() {
    // The phone has to be asked once. It then keeps to it, also while the app is closed.
    void registerBackground();
    return triggers.start();
  },
};

/** The newest run that is over, whoever started it. For the self-check screen of the test builds. */
export const lastRun = (): Run | null => engine.state().last;

/** What the engine itself says of it: why it waits, until when, and what is on its way. Followed. */
export const useSyncStatus = (): SyncStatus =>
  useSyncExternalStore(engine.subscribe, engine.status, engine.status);

/** How the sending goes for who is signed in, followed. */
export function useSending(): Progress {
  const { memberId } = useAuth();
  const state = useSyncExternalStore(engine.subscribe, engine.state, engine.state);
  return progressOf(state, memberId, useSyncStatus().sessionOver);
}
