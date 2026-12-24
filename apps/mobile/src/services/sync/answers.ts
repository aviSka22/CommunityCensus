import type { Outgoing, Sending } from '@/services/record-store/sending';

import type { TrustedKeys } from './keys';
import { checkReceipt } from './receipt-check';

export type Fields = Readonly<Record<string, unknown>>;

/** What became of one household in a request that had an answer. In all but two it stayed here. */
export type Outcome =
  | 'received'
  | 'held'
  /** The server took it for later. */
  | 'stayed'
  /** The server had no time for it, which is no fault of the household (PA-51). */
  | 'busy'
  /** A receipt came, and failed a check. */
  | 'failedChecks'
  /** Its receipt passed every check but the last: the server's ledger is newer than the phone's. */
  | 'newerLedger';

/** A word of the server is written down only where it is a code. */
export const codeIn = (said: unknown): string | null =>
  typeof said === 'string' && /^[a-z][a-z_]{0,39}$/.test(said) ? said : null;

/**
 * One answer for each household that was asked about, in the same order. Anything else is no answer
 * to this request, and then nothing in it counts, not even what looks right.
 */
export function answersIn(reply: unknown, batch: readonly Outgoing[]): readonly Fields[] | null {
  const items = (reply as { items?: unknown } | null | undefined)?.items;
  if (!Array.isArray(items) || items.length !== batch.length) return null;
  const areTheirs = batch.every(
    ({ recordId }, at) => (items[at] as Fields | null)?.['record_id'] === recordId,
  );
  return areTheirs ? (items as Fields[]) : null;
}

/** The server had no time for this household. */
export const isBusy = ({ answer, reason }: Fields): boolean =>
  answer === 'try_later' && reason === 'busy';

const epochIn = (receipt: unknown): number =>
  Number((receipt as { ledger_epoch?: unknown }).ledger_epoch);

export interface Taking {
  readonly sending: Sending;
  readonly keys: TrustedKeys;
  /** A receipt of a newer ledger counts against nobody yet: its household is sent once more. */
  readonly mayBeNewer: boolean;
}

/** Without a receipt that passes every check, the household stays as it is. */
export async function takeAnswer(
  { sending, keys, mayBeNewer }: Taking,
  recordId: string,
  said: Fields,
): Promise<Outcome> {
  const { answer, reason } = said;
  if (answer !== 'received' && answer !== 'held' && answer !== 'already_held') {
    const code = (answer === 'try_later' ? codeIn(reason) : null) ?? 'unreadable';
    await sending.noteFailure([recordId], { code, countsAgainstIt: !isBusy(said) });
    return isBusy(said) ? 'busy' : 'stayed';
  }
  const known = await sending.known(recordId);
  const receipt = checkReceipt(said['receipt'], { recordId, keys, ...known });
  if (typeof receipt === 'string') {
    const isNewer =
      receipt === 'receipt_ledger_epoch' && epochIn(said['receipt']) > known.ledgerEpoch;
    if (isNewer && mayBeNewer) return 'newerLedger';
    await sending.noteFailure([recordId], {
      code: receipt,
      countsAgainstIt: true,
      isReceipt: true,
    });
    return 'failedChecks';
  }
  const isAgain = answer === 'already_held';
  const to = (isAgain ? said['original_answer'] : answer) === 'held' ? 'held' : 'received';
  const holdReason = to === 'held' ? codeIn(isAgain ? said['hold_reason'] : reason) : null;
  await sending.keep(receipt, { to, answer, holdReason });
  return to;
}
