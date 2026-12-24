import { ACCEPT_STANDIN_MARKER } from '@/config/build-constants';
import { isInLedger, ledgerIn } from '@/services/record-store/known-ledger';
import { applyMove } from '@/services/record-store/moves';
import { writeStatus } from '@/services/record-store/phone-status';

import type { AnswerPart } from './answer-part';
import { checkMarker } from './checkin-check';
import { markersIn } from './checkin-markers';
import { currentReceipts } from './current-receipts';
import { daysAfter, LEAST_TRIM_DAYS } from './server-days';

/**
 * What stands in a verified copy off the server's site becomes Secured (sync-protocol, section 10).
 * It is the first of two things without which no byte ever goes: the trim asks the server again, for
 * each household. The time of the answer only says when that may be.
 */
export const applyMarker: AnswerPart = async (transaction, { answer, keys, changed }) => {
  const known = await ledgerIn(transaction);
  const { securedUpTo } = await markersIn(transaction);
  const marker = checkMarker(answer.secured, {
    ...{ keys, securedUpTo, ledgerEpoch: known.ledgerEpoch },
    acceptsStandin: ACCEPT_STANDIN_MARKER,
  });
  if (typeof marker === 'string') return;
  // On the upload credential the server says nothing of the days.
  const days = Math.max(answer.trim_days ?? 0, LEAST_TRIM_DAYS);
  const byAnswer = daysAfter(answer.server_time, days);
  // Nobody has signed the time of the answer. Where the clock of the server has gone back behind the
  // one that is signed, the days count from that.
  const byMarker = daysAfter(marker.published_at, days);
  if (byAnswer === null || byMarker === null) return;
  const trimAt = byAnswer > byMarker ? byAnswer : byMarker;

  await writeStatus(transaction, 'secured_epoch', String(marker.ledger_epoch));
  await writeStatus(transaction, 'secured_up_to', String(marker.secured_up_to));
  const receipts = await currentReceipts(transaction, "record.state IN ('received', 'held')");
  for (const receipt of receipts) {
    if (receipt.ledger_no > marker.secured_up_to || !isInLedger(receipt, known)) continue;
    await applyMove(transaction, receipt.record_id, 'secured', { kind: 'marker_verified', marker });
    changed('records');
  }
  await transaction.run(
    "UPDATE record SET trim_at = ? WHERE state = 'secured' AND trim_at IS NULL",
    trimAt,
  );
};
