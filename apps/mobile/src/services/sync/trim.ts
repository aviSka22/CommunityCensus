import { applyMove } from '@/services/record-store/moves';
import type { Receipt, VerifiedHeld } from '@/services/record-store/types';
import type { Transaction } from '@/storage/database';

import {
  CHECKIN_STRUCTURE,
  type Applying,
  type CheckinAnswer,
  type CheckinFile,
} from './answer-part';
import { checkHeld } from './checkin-check';
import { currentReceipts } from './current-receipts';
import type { TrustedKeys } from './keys';
import { sendAgain } from './send-again';

/** What the request asked about one file, and what came back. */
export interface Trimming {
  /** Its `held` is good for this one answer: it is signed with the answer's own `server_time`. */
  readonly answer: CheckinAnswer;
  readonly keys: TrustedKeys;
  /** What the request named of this file. Of nothing else does it mean anything to be left out. */
  readonly asked: readonly Receipt[];
  readonly changed: Applying['changed'];
}

/**
 * Secured, and its time has come by the clock of the server. What stands nowhere but on this phone
 * is never due: a change that was not sent, or one that is being written.
 */
const DUE = `record.state = 'secured'
  AND record.trim_at <= (SELECT value FROM phone_status WHERE key = 'server_time')
  AND record.received_rev = record.latest_rev AND record.change_not_sent = 0
  AND NOT EXISTS (SELECT 1 FROM draft WHERE draft.record_id = record.id)`;

/** The receipts of the households whose trim time has come, as they stand here, the oldest first. */
export const dueToTrim = (
  from: Pick<Transaction, 'all'>,
  structure: number,
  most: number,
): Promise<readonly Receipt[]> =>
  structure < CHECKIN_STRUCTURE
    ? Promise.resolve([])
    : currentReceipts(from, `${DUE} ORDER BY record.trim_at, record.rowid LIMIT ?`, most);

/** The family asked to be erased (S39): the name of its head goes too, wherever this phone has it. */
async function forgetErased(
  transaction: Transaction,
  which: string,
  ...values: string[]
): Promise<void> {
  const erased = await transaction.all<{ id: string }>(
    `SELECT id FROM record WHERE server_status = 'erased' AND head_name IS NOT NULL AND ${which}`,
    ...values,
  );
  for (const { id } of erased) {
    const keys = 'UPDATE household_key SET head_name = NULL, head_key = NULL WHERE record_id = ?';
    await transaction.run(keys, id);
    await transaction.run('UPDATE record SET head_name = NULL WHERE id = ?', id);
  }
}

/**
 * The one step that takes bytes of a saved household away (CLAUDE.md, rule 1). The database allows
 * it for the household that has a permit, and for no other. What stays is the summary: reference,
 * head's name, village, receipt, dates and what the server said.
 */
async function letGo(
  transaction: Transaction,
  recordId: string,
  held: VerifiedHeld,
  now: string,
): Promise<void> {
  await transaction.run('INSERT INTO trim_permit (record_id) VALUES (?)', recordId);
  await transaction.run('DELETE FROM revision WHERE record_id = ?', recordId);
  await transaction.run('UPDATE household_key SET mobile = NULL WHERE record_id = ?', recordId);
  await forgetErased(transaction, 'id = ?', recordId);
  await applyMove(transaction, recordId, 'trimmed', { kind: 'held_verified', held });
  await transaction.run('UPDATE record SET trimmed_at = ? WHERE id = ?', now, recordId);
  await transaction.run('DELETE FROM trim_permit WHERE record_id = ?', recordId);
}

/**
 * After an answer is applied, for each household that this very request has asked about. The server
 * has just signed that it holds it, and it is trimmed; or the signed list leaves it out, and it goes
 * again. Each is a transaction of its own, and one that fails is due again the next time.
 */
export async function trimDue(file: CheckinFile, trimming: Trimming): Promise<void> {
  const { member, now, write } = file;
  const { answer, keys, asked, changed } = trimming;
  const { database, structure } = member;
  if (structure < CHECKIN_STRUCTURE) return;
  // Of a family that asked for it only after its household was trimmed.
  await write((transaction) => forgetErased(transaction, "state = 'trimmed'"));
  const held = checkHeld(answer.held, { keys, serverTime: answer.server_time });
  if (typeof held === 'string') return;

  /** Everything is read again: a change may have been opened while the request was on its way. */
  const settle = (recordId: string) =>
    write(async (transaction) => {
      const [due] = await currentReceipts(transaction, `${DUE} AND record.id = ?`, recordId);
      if (due === undefined) return null;
      const isHeld = held.records.some(
        (one) => one.record_id === recordId && one.payload_hash === due.payload_hash,
      );
      if (isHeld) await letGo(transaction, recordId, held, now());
      else await sendAgain(transaction, structure, recordId, { kind: 'held_missing', held });
      return isHeld ? 'records' : 'saved';
    });
  let isAnyGone = false;
  for (const { record_id: recordId } of asked) {
    const what = await settle(recordId).catch(() => null);
    if (what !== null) changed(what);
    isAnyGone ||= what === 'records';
  }
  if (isAnyGone) await database.emptyLog();
}
