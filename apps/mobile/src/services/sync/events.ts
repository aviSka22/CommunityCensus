import type { Ending } from '@/services/record-store/sending';

import type { Counts } from './sender';

/** What starts a run. */
export type Trigger =
  /** The app was opened or brought to the front, or a member has signed in. */
  | 'opened'
  | 'saved'
  | 'sync_now'
  /** The network is back, or is another one. */
  | 'network'
  | 'push'
  /** The phone gave the app a moment in the background. */
  | 'background'
  /** A wait is over. */
  | 'timer';

/** Why a run that is over left households behind, where the member or the phone can do something. */
export type PauseReason = 'no_network' | 'sign_in' | 'server_busy' | 'certificate_date';

/** What the engine tells. IDs, codes and counts only, and nothing of another member's households. */
export type SyncEvent =
  | { readonly kind: 'run_started'; readonly trigger: Trigger }
  /** The result and the counts are those of who was signed in when it started. */
  | { readonly kind: 'run_finished'; readonly result: Ending; readonly counts: Counts }
  /** They were in a request that is over. Their state is read again. */
  | { readonly kind: 'record_changed'; readonly recordIds: readonly string[] }
  | { readonly kind: 'paused'; readonly reason: PauseReason }
  | { readonly kind: 'resumed' };

/** How the sending stands for who is signed in. A new object only where something has changed. */
export interface SyncStatus {
  /** Households without a receipt, also in files that were set aside, as last counted. */
  readonly waiting: number;
  /** A run is under way, for whomever. Sync now starts none meanwhile. */
  readonly isRunning: boolean;
  /** In a request now. */
  readonly inFlight: readonly string[];
  /** When the next run comes by itself. Null where none does. */
  readonly nextRunAt: string | null;
  /** The last run that asked the server anything. */
  readonly last: { readonly result: Ending; readonly at: string } | null;
  readonly paused: PauseReason | null;
  readonly batchSize: number;
  /**
   * The server's word that the session is over. What is sent goes on the upload credential from
   * then on, and is held at the server until the member signs in again (PA-34).
   */
  readonly sessionOver: string | null;
}
