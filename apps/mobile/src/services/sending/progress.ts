import type { SenderState } from '@/services/sync/sender';

/** How the sending goes, as far as a screen shows it. */
export interface Progress {
  /** Households of the member are in a request now. */
  readonly isSending: boolean;
  /** Why the last run left households behind, where that is something to tell. */
  readonly stopped: 'sign_in_needed' | 'certificate_date' | 'failed' | null;
}

/** For one member: how it went with another's households is nothing that they are shown. */
export function progressOf({ sendingFor, last }: SenderState, memberId: string | null): Progress {
  const isSending = memberId !== null && sendingFor === memberId;
  if (last === null || last.memberId !== memberId) return { isSending, stopped: null };
  const { ending, received, held } = last;
  // Some went through: the number of those that wait says the rest. None did: it did not work.
  if (ending === 'some_left') return { isSending, stopped: received + held > 0 ? null : 'failed' };
  return { isSending, stopped: ending === 'all_sent' ? null : ending };
}
