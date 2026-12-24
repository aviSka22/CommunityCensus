import { ACCEPT_STANDIN_MARKER } from '@/config/build-constants';
import { isInLedger, ledgerIn } from '@/services/record-store/known-ledger';
import { applyMove } from '@/services/record-store/moves';
import { writeStatus } from '@/services/record-store/phone-status';

import type { AnswerPart } from './answer-part';
import { checkMarker } from './checkin-check';
import { markersIn } from './checkin-markers';
import { currentReceipts } from './current-receipts';

/** From Secured on, whatever else the server says. On the upload credential it says nothing. */
const LEAST_TRIM_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
/** The one form in which the server writes a time. The database compares two of them as texts. */
const SERVER_TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/;

/** So many days after a time of the server, to its last decimal. Null where that is no such time. */
function daysAfter(time: string, days: number): string | null {
  if (!SERVER_TIME.test(time)) return null;
  const day = new Date(Date.parse(time.slice(0, 10)) + days * DAY_MS);
  if (Number.isNaN(day.getTime())) return null;
  const later = `${day.toISOString().slice(0, 10)}${time.slice(10)}`;
  return later > time ? later : null;
}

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
  const days = Math.max(answer.trim_days ?? 0, LEAST_TRIM_DAYS);
  const byAnswer = daysAfter(answer.server_time, days);
  // Nobody has signed the time of the answer. Where the clock of the server has gone back behind the
  // one that is signed, the days count from that.
  const byMarker = daysAfter(marker.published_at, days);
  if (byAnswer === null || byMarker === null) return;
  const trimAt = byAnswer > byMarker ? byAnswer : byMarker;

  await writeStatus(transaction, 'secured_epoch', String(marker.ledger_epoch));
  await writeStatus(transaction, 'secured_up_to', String(marker.secured_up_to));
  const upTo = "record.state IN ('received', 'held') AND receipt.ledger_no <= ?";
  const receipts = await currentReceipts(transaction, upTo, marker.secured_up_to);
  for (const receipt of receipts) {
    if (!isInLedger(receipt, known)) continue;
    await applyMove(transaction, receipt.record_id, 'secured', { kind: 'marker_verified', marker });
    changed('records');
  }
  await transaction.run(
    "UPDATE record SET trim_at = ? WHERE state = 'secured' AND trim_at IS NULL",
    trimAt,
  );
};
