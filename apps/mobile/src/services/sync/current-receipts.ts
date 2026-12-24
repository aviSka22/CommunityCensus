import type { Receipt } from '@/services/record-store/types';
import type { Transaction } from '@/storage/database';

/**
 * Of each household the one receipt that counts: the last for the revision that the server has.
 * What a restore of the server lost was sent again, and its older receipts only stay as history.
 */
const CURRENT = `SELECT receipt.record_id, receipt.rev, receipt.payload_hash, receipt.ledger_no,
    receipt.ledger_epoch, receipt.server_time, receipt.key_id, receipt.signature
  FROM record JOIN receipt
    ON receipt.record_id = record.id AND receipt.rev = record.received_rev
  WHERE NOT EXISTS (
    SELECT 1 FROM receipt AS later
    WHERE later.record_id = receipt.record_id AND later.rev = receipt.rev
      AND (later.ledger_epoch, later.ledger_no) > (receipt.ledger_epoch, receipt.ledger_no))`;

/** Those of the households of which this is true. It can order and limit them too. */
export const currentReceipts = (
  from: Pick<Transaction, 'all'>,
  which: string,
  ...values: (string | number)[]
): Promise<readonly Receipt[]> => from.all<Receipt>(`${CURRENT} AND ${which}`, ...values);
