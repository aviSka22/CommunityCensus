import { isInLedger, type KnownLedger } from '@/services/record-store/known-ledger';
import type { Receipt, RevisionHash, VerifiedReceipt } from '@/services/record-store/types';

import type { TrustedKeys } from './keys';
import { failedSignature, hasFields } from './signature';

/** Why a receipt is not believed, by what it failed on. */
export type FailedCheck =
  /** There is none, or it is not one at all. */
  | 'receipt_unreadable'
  | 'receipt_record_id'
  | 'receipt_payload_hash'
  | 'receipt_rev'
  | 'receipt_key_id'
  | 'receipt_signature'
  | 'receipt_ledger_epoch';

/** What the phone itself knows of the household that it sent, and of the server's ledger. */
export interface HeldHere extends KnownLedger {
  readonly recordId: string;
  /** Every revision that is still on the phone. */
  readonly revisions: readonly RevisionHash[];
  readonly keys: TrustedKeys;
}

const FIELDS = {
  texts: ['record_id', 'payload_hash', 'server_time', 'key_id', 'signature'],
  numbers: ['rev', 'ledger_no', 'ledger_epoch'],
};
const isReceipt = (said: unknown): said is Receipt => hasFields(said, FIELDS);

/** What the server signs, version 1 (data/reference/receipt/README.md). It never changes. */
export const signedText = (receipt: Receipt): string =>
  [
    'census-receipt-v1',
    receipt.record_id,
    receipt.rev,
    receipt.payload_hash,
    receipt.ledger_no,
    receipt.ledger_epoch,
    // As it came. A time that is read and written again loses decimals.
    receipt.server_time,
    receipt.key_id,
  ].join('\n');

/**
 * The checks of sync-protocol section 5, in their fixed order. Only what passes all of them says
 * that a household was sent, and only this gives a `VerifiedReceipt`. None is ever loosened.
 */
export function checkReceipt(said: unknown, here: HeldHere): VerifiedReceipt | FailedCheck {
  if (!isReceipt(said)) return 'receipt_unreadable';
  if (said.record_id !== here.recordId) return 'receipt_record_id';
  const revision = here.revisions.find(({ hash }) => hash === said.payload_hash);
  if (revision === undefined) return 'receipt_payload_hash';
  if (said.rev !== revision.rev) return 'receipt_rev';
  const failed = failedSignature(said, signedText(said), here.keys);
  if (failed !== null) return `receipt_${failed}`;
  if (!isInLedger(said, here)) return 'receipt_ledger_epoch';
  return said as VerifiedReceipt;
}
