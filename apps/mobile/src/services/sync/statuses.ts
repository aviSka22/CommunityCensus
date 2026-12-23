import { applyMove, type State } from '@/services/record-store/moves';
import type { Transaction } from '@/storage/database';

import {
  CHECKIN_STRUCTURE,
  type AnswerPart,
  type Applying,
  type CheckinAnswer,
} from './answer-part';
import { isLater, markersIn, writeStatusMarker } from './checkin-markers';

type Said = NonNullable<CheckinAnswer['statuses']>[number];

/**
 * The server's later word on one household. It is about what the member reads: nobody signs it, so
 * no byte, no sending and no trimming ever hangs on it (sync-protocol, section 3).
 */
async function takeStatus(
  transaction: Transaction,
  { record_id: recordId, status, reason_code: reason, ledger_no: ledgerNo }: Said,
  changed: Applying['changed'],
): Promise<void> {
  const [record] = await transaction.all<{ state: State; known: number | null }>(
    'SELECT state, server_status_ledger_no AS known FROM record WHERE id = ?',
    recordId,
  );
  // It can be in another file of this member, or on another phone of theirs.
  if (record === undefined || ledgerNo <= (record.known ?? 0)) return;
  // The word before is taken back. Its number stays, so that the same word cannot come again.
  const isCleared = status === 'cleared';
  await transaction.run(
    `UPDATE record SET server_status = ?, server_status_reason = ?, server_status_ledger_no = ?
     WHERE id = ?`,
    isCleared ? null : status,
    isCleared ? null : reason,
    ledgerNo,
    recordId,
  );
  if (status === 'released') {
    // Whatever is said of it later, it is not held any more.
    await transaction.run('UPDATE record SET hold_reason = NULL WHERE id = ?', recordId);
    if (record.state === 'held') {
      await applyMove(transaction, recordId, 'received', { kind: 'status_verified', status });
    }
  }
  changed('records');
}

export const applyStatuses: AnswerPart = async (transaction, { answer, structure, changed }) => {
  const { statuses, status_marker: upTo } = answer;
  if (structure < CHECKIN_STRUCTURE || !statuses || !upTo) return;
  const known = await markersIn(transaction);
  // The numbers of an epoch that the file does not go by yet say nothing beside those that it has.
  // They come again once the instruction for it is here.
  if (upTo.epoch !== known.epoch) return;
  for (const said of statuses) await takeStatus(transaction, said, changed);
  if (isLater(upTo, known.status)) await writeStatusMarker(transaction, upTo);
};
