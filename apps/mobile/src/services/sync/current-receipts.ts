import { isInLedger, ledgerIn } from '@/services/record-store/known-ledger';
import type { Receipt } from '@/services/record-store/types';
import type { Transaction } from '@/storage/database';

/** Every receipt for the revision that the server has. Of each household the last one comes first. */
const RECEIPTS = `SELECT receipt.record_id, receipt.rev, receipt.payload_hash, receipt.ledger_no,
    receipt.ledger_epoch, receipt.server_time, receipt.key_id, receipt.signature
  FROM record JOIN receipt
    ON receipt.record_id = record.id AND receipt.rev = record.received_rev`;
const LAST_FIRST = `record.trim_at, record.rowid,
  receipt.ledger_epoch DESC, receipt.ledger_no DESC`;

/**
 * Of each household of which this is true the one receipt that counts: the last of those whose
 * entry the ledger still has, by all that the phone knows of it. What the server has lost was sent
 * again, so there can be more than one, and the higher number can be the one that was lost. Where
 * no entry is left, it is the last of all. The oldest by their trim time come first.
 */
export async function currentReceipts(
  from: Pick<Transaction, 'all'>,
  which: string,
  ...values: (string | number)[]
): Promise<readonly Receipt[]> {
  const known = await ledgerIn(from);
  const all = await from.all<Receipt>(
    `${RECEIPTS} WHERE ${which} ORDER BY ${LAST_FIRST}`,
    ...values,
  );
  const current = new Map<string, Receipt>();
  for (const receipt of all) {
    const later = current.get(receipt.record_id);
    if (later === undefined || (!isInLedger(later, known) && isInLedger(receipt, known))) {
      current.set(receipt.record_id, receipt);
    }
  }
  return [...current.values()];
}
