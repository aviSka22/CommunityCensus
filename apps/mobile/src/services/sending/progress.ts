import type { SenderState } from '@/services/sync/sender';

/** How the sending goes, as far as a screen shows it. Only the engine of S16 tells of the date. */
export interface Progress {
  /** Households of the member are in a request now. */
  readonly isSending: boolean;
  /** Why the last run left households behind, where that is something to tell. */
  readonly stopped: 'sign_in_needed' | 'certificate_date' | 'failed' | null;
}

/**
 * The server's words after which only the member can go on, by signing in again. The others say
 * that a leader or the server has stopped something, and S26 gives them their own words.
 */
const ASKS_FOR_SIGN_IN: readonly string[] = ['session_expired', 'sign_in_required', 'no_session'];
export const asksForSignIn = (sessionOver: string | null): boolean =>
  ASKS_FOR_SIGN_IN.includes(sessionOver ?? '');

/**
 * For one member: how it went with another's households is nothing that they are shown.
 * `sessionOver`: the server's word on it. The households go all the same, and are held until the
 * member signs in again (PA-34).
 */
export function progressOf(
  { sendingFor, last }: SenderState,
  memberId: string | null,
  sessionOver: string | null,
): Progress {
  const isSending = memberId !== null && sendingFor === memberId;
  if (memberId !== null && asksForSignIn(sessionOver)) {
    return { isSending, stopped: 'sign_in_needed' };
  }
  if (last === null || last.memberId !== memberId) return { isSending, stopped: null };
  const { ending, received, held } = last;
  // Some went through: the number of those that wait says the rest. None did: it did not work.
  if (ending === 'some_left') return { isSending, stopped: received + held > 0 ? null : 'failed' };
  return { isSending, stopped: ending === 'all_sent' ? null : ending };
}
