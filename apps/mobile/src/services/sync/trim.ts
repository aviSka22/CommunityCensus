import { forgetHead, forgetNumber } from '@/services/record-store/household-keys';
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
import { daysAfter, LEAST_TRIM_DAYS } from './server-days';

/** What the request asked about one file, and what came back. */
export interface Trimming {
  /** Its `held` is good for this one answer: it is signed with the answer's own `server_time`. */
  readonly answer: CheckinAnswer;
  readonly keys: TrustedKeys;
  /** What the request named of this file. Of nothing else does it mean anything to be left out. */
  readonly asked: readonly Receipt[];
  readonly changed: Applying['changed'];
}

/** Secured, and its time has come by the clock of the server: now the server is asked for it. */
const DUE = `record.state = 'secured'
  AND record.trim_at <= (SELECT value FROM phone_status WHERE key = 'server_time')`;

/**
 * Nothing of it stands on this phone alone: no change that was not sent, and none that is being
 * written. Without that it never goes, whatever the server says, and the database refuses it too.
 */
const STANDS_ELSEWHERE = `record.received_rev = record.latest_rev AND record.change_not_sent = 0
  AND NOT EXISTS (SELECT 1 FROM draft WHERE draft.record_id = record.id)`;

const OLDEST_DUE = `SELECT record.id FROM record WHERE ${DUE}
  ORDER BY record.trim_at, record.rowid LIMIT ?`;

/** The receipts of the households whose trim time has come, as they stand here, the oldest first. */
export const dueToTrim = (
  from: Pick<Transaction, 'all'>,
  structure: number,
  most: number,
): Promise<readonly Receipt[]> =>
  structure < CHECKIN_STRUCTURE
    ? Promise.resolve([])
    : currentReceipts(from, `record.id IN (${OLDEST_DUE})`, most);

/** The family asked to be erased (S39): the name of its head goes too, wherever this phone has it. */
async function forgetErased(
  transaction: Transaction,
  which: string,
  ...values: string[]
): Promise<boolean> {
  const erased = await transaction.all<{ id: string }>(
    `SELECT id FROM record WHERE server_status = 'erased' AND head_name IS NOT NULL AND ${which}`,
    ...values,
  );
  for (const { id } of erased) {
    await forgetHead(transaction, id);
    await transaction.run('UPDATE record SET head_name = NULL WHERE id = ?', id);
  }
  return erased.length > 0;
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
  await forgetNumber(transaction, recordId);
  await forgetErased(transaction, 'id = ?', recordId);
  await applyMove(transaction, recordId, 'trimmed', { kind: 'held_verified', held });
  await transaction.run('UPDATE record SET trimmed_at = ? WHERE id = ?', now, recordId);
  await transaction.run('DELETE FROM trim_permit WHERE record_id = ?', recordId);
}

/** What becomes of one household. All is read again: since the question a change may have begun. */
const settle = ({ member, now, write }: CheckinFile, recordId: string, held: VerifiedHeld) =>
  write(async (transaction) => {
    const [due] = await currentReceipts(transaction, `${DUE} AND record.id = ?`, recordId);
    if (due === undefined) return null;
    const isHeld = held.records.some(
      (one) => one.record_id === recordId && one.payload_hash === due.payload_hash,
    );
    if (!isHeld) {
      await sendAgain(transaction, member.structure, recordId, { kind: 'held_missing', held });
      return 'saved';
    }
    const mayGo = `SELECT id FROM record WHERE record.id = ? AND ${STANDS_ELSEWHERE}`;
    if ((await transaction.all(mayGo, recordId)).length > 0) {
      await letGo(transaction, recordId, held, now());
      return 'records';
    }
    // It stays for good. That the server still has it is asked again in a week.
    const next = daysAfter(held.server_time, LEAST_TRIM_DAYS) ?? held.server_time;
    await transaction.run('UPDATE record SET trim_at = ? WHERE id = ?', next, recordId);
    return null;
  });

/**
 * After an answer is applied, for each household that this very request has asked about. The server
 * has just signed that it holds it, and it is trimmed, or stays where something of it stands here
 * alone; or the signed list leaves it out, and it goes again. Each is a transaction of its own. One
 * that fails holds back no other, and is due again the next time.
 */
export async function trimDue(file: CheckinFile, trimming: Trimming): Promise<void> {
  const { answer, keys, asked, changed } = trimming;
  const { database, structure } = file.member;
  if (structure < CHECKIN_STRUCTURE) return;
  const held = checkHeld(answer.held, { keys, serverTime: answer.server_time });
  let isAnyGone = false;
  if (typeof held !== 'string') {
    for (const { record_id: recordId } of asked) {
      const what = await settle(file, recordId, held).catch(() => null);
      if (what !== null) changed(what);
      isAnyGone ||= what === 'records';
    }
  }
  // A family can ask for it only after its household was trimmed.
  const later = file.write((transaction) => forgetErased(transaction, "state = 'trimmed'"));
  isAnyGone = (await later.catch(() => false)) || isAnyGone;
  if (isAnyGone) await database.writeAnew();
}
