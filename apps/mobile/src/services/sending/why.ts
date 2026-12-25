import type { SyncStatus } from '@/services/sync/events';

import { asksForSignIn, type Progress } from './progress';

/** Why households stay on the phone. The first two ask something of the member. */
export type WhyNotSent = 'sign_in' | 'check_date' | 'busy' | 'no_answer' | 'failed';
/** What the engine knows of it. */
export type Waits = Pick<SyncStatus, 'paused' | 'sessionOver'>;

/**
 * The one reason that is told. What the member has to do is said until it is done, also while a run
 * goes on. Else what stopped the last run is no news during the next, and without a network the
 * strip has said why.
 */
export function whyNotSent(
  { isSending, stopped }: Progress,
  { paused, sessionOver }: Waits,
  isOffline: boolean,
): WhyNotSent | null {
  if (asksForSignIn(sessionOver)) return 'sign_in';
  if (paused === 'certificate_date') return 'check_date';
  if (isSending) return null;
  if (paused === 'sign_in' || stopped === 'sign_in_needed') return 'sign_in';
  if (stopped === 'certificate_date') return 'check_date';
  if (isOffline) return null;
  if (paused === 'server_busy') return 'busy';
  if (paused === 'no_network') return 'no_answer';
  return stopped;
}
