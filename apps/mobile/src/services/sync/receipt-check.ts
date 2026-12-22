import { ed25519 } from '@noble/curves/ed25519.js';

import type { Receipt, RevisionHash, VerifiedReceipt } from '@/services/record-store/types';

import { fromBase64 } from './base64';
import type { TrustedKeys } from './keys';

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

/** What the phone itself knows of the household that it sent. */
export interface HeldHere {
  readonly recordId: string;
  /** Every revision that is still on the phone. */
  readonly revisions: readonly RevisionHash[];
  readonly ledgerEpoch: number;
  readonly keys: TrustedKeys;
}

const TEXTS = ['record_id', 'payload_hash', 'server_time', 'key_id', 'signature'] as const;
const NUMBERS = ['rev', 'ledger_no', 'ledger_epoch'] as const;

function isReceipt(said: unknown): said is Receipt {
  if (typeof said !== 'object' || said === null) return false;
  const fields = said as Readonly<Record<string, unknown>>;
  return (
    TEXTS.every((name) => typeof fields[name] === 'string') &&
    NUMBERS.every((name) => Number.isSafeInteger(fields[name]))
  );
}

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

function isSignedWith(key: Uint8Array, receipt: Receipt): boolean {
  const signature = fromBase64(receipt.signature);
  if (signature === null) return false;
  try {
    const text = new TextEncoder().encode(signedText(receipt));
    // By the letter of RFC 8032, and not by the looser rule that is the library's own choice.
    return ed25519.verify(signature, text, key, { zip215: false });
  } catch {
    // The library throws at a signature that is too short or too long.
    return false;
  }
}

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
  const key = here.keys.get(said.key_id);
  if (key === undefined) return 'receipt_key_id';
  if (!isSignedWith(key, said)) return 'receipt_signature';
  // S17 takes an older epoch too, where the server's own signed word covers it.
  if (said.ledger_epoch !== here.ledgerEpoch) return 'receipt_ledger_epoch';
  return said as VerifiedReceipt;
}
