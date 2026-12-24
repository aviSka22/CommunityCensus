import { isInLedger, ledgerIn, raisedBy, writeLedger } from '@/services/record-store/known-ledger';
import type { VerifiedResend } from '@/services/record-store/types';
import type { Transaction } from '@/storage/database';

import { CHECKIN_STRUCTURE, type AnswerPart, type Applying } from './answer-part';
import { checkInstruction } from './checkin-check';
import { markersIn, noteLostTrimmed, writeStatusMarker } from './checkin-markers';
import { currentReceipts } from './current-receipts';
import { sendAgain } from './send-again';

/** One restore of the server: what stood in its ledger above the floor, it has not any more. */
async function follow(
  transaction: Transaction,
  instruction: VerifiedResend,
  { structure, changed }: Applying,
): Promise<void> {
  const { ledger_epoch: epoch, floor } = instruction;
  const known = await ledgerIn(transaction);
  const { status } = await markersIn(transaction);

  const lost = await currentReceipts(
    transaction,
    "record.state IN ('received', 'held', 'secured') AND receipt.ledger_no > ?",
    floor,
  );
  for (const { record_id: recordId } of lost) {
    await sendAgain(transaction, structure, recordId, { kind: 'resend_verified', instruction });
    changed('saved');
  }
  // Of these nothing is left to send. The server can only be told which ones it has lost, and what
  // an earlier restore took was told then.
  const above = "record.state = 'trimmed' AND receipt.ledger_no > ?";
  const trimmed = await currentReceipts(transaction, above, floor);
  const lostNow = trimmed.filter((receipt) => isInLedger(receipt, known));
  if (lostNow.length > 0) {
    await noteLostTrimmed(
      transaction,
      lostNow.map(({ record_id: recordId }) => recordId),
    );
  }

  await writeLedger(transaction, raisedBy(known, instruction));
  await writeStatusMarker(transaction, { epoch, ledger_no: Math.min(status.ledger_no, floor) });
  if (structure < CHECKIN_STRUCTURE) return;
  // What the server said later of a household it has forgotten too, where that stood above the
  // floor. It counts on from there, so the same word, or a truer one, has a lower number now.
  await transaction.run(
    `UPDATE record SET server_status = NULL, server_status_reason = NULL,
       server_status_ledger_no = NULL WHERE server_status_ledger_no > ?`,
    floor,
  );
  changed('records');
}

/**
 * The instructions of the server, the oldest first (sync-protocol, section 5). One that this file
 * has followed is passed over: the answer can be for an older file of the member too. The first that
 * is neither known nor the next one ends it, because behind a missing one stands a floor of which
 * nobody has told.
 */
export const applyResend: AnswerPart = async (transaction, applying) => {
  const { answer, keys } = applying;
  for (const said of answer.resend) {
    const { ledgerEpoch } = await ledgerIn(transaction);
    if (said?.ledger_epoch <= ledgerEpoch) continue;
    const instruction = checkInstruction(said, { keys, ledgerEpoch });
    if (typeof instruction === 'string') return;
    await follow(transaction, instruction, applying);
  }
};
