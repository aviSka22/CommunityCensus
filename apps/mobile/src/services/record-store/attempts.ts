import type { Transaction } from '@/storage/database';
import type { SendableFile } from '@/storage/lending';

import { readStatus, writeStatus } from './phone-status';
import type { StoreTools } from './tools';

export interface Failure {
  /** The server's code, the check that failed, or why there was no answer. */
  readonly code: string;
  /** Not where the server was busy, or the whole request came to nothing. */
  readonly countsAgainstIt: boolean;
  /** A receipt came, and failed a check. */
  readonly isReceipt?: boolean;
}

/** So many failures of its own in a row, and a household is tried once an hour (stage S16). */
export const STUCK_AFTER = 5;
const HOUR_MS = 60 * 60 * 1000;

/** What an attempt does to the row of failures of one household. */
const ENDS_IT = [0, 0] as const;
const LEAVES_IT = [1, 0] as const;
const ADDS_ONE = [1, 1] as const;

export const anHourAfter = (at: string): string =>
  `${new Date(Date.parse(at) + HOUR_MS).toISOString().slice(0, 19)}Z`;

/** How often each household was tried, and which of them is stuck. It moves no state. */
export function createAttempts({ member, now }: Pick<StoreTools<SendableFile>, 'member' | 'now'>) {
  // The file of a phone where the change of structure failed still sends its households. It holds
  // no row of an attempt, so nothing in it is ever stuck.
  const canCount = member.structure >= 2;

  async function note(
    transaction: Transaction,
    recordId: string,
    answer: string,
    [kept, added]: readonly [number, number],
  ): Promise<void> {
    await transaction.run(
      `INSERT INTO sync_attempt
         (record_id, attempts, consecutive_failures, last_attempt_at, last_answer)
       VALUES (?, 1, ?, ?, ?)
       ON CONFLICT (record_id) DO UPDATE SET
         attempts = attempts + 1,
         consecutive_failures = consecutive_failures * ? + excluded.consecutive_failures,
         last_attempt_at = excluded.last_attempt_at,
         last_answer = excluded.last_answer`,
      recordId,
      added,
      now(),
      answer,
      kept,
    );
  }

  const settle = (transaction: Transaction, recordId: string, stuck: 0 | 1, due: string | null) =>
    transaction
      .run('UPDATE sync_attempt SET next_attempt_at = ? WHERE record_id = ?', due, recordId)
      .then(() => transaction.run('UPDATE record SET stuck = ? WHERE id = ?', stuck, recordId));

  /** After its fifth failure in a row, and after each one more, it waits an hour. */
  async function holdBack(transaction: Transaction, recordId: string): Promise<void> {
    const [row] = await transaction.all<{ failures: number }>(
      'SELECT consecutive_failures AS failures FROM sync_attempt WHERE record_id = ?',
      recordId,
    );
    if ((row?.failures ?? 0) < STUCK_AFTER) return;
    await settle(transaction, recordId, 1, anHourAfter(now()));
  }

  return {
    canCount,

    /** The server has it. */
    async success(transaction: Transaction, recordId: string, answer: string): Promise<void> {
      if (!canCount) return;
      await note(transaction, recordId, answer, ENDS_IT);
      await settle(transaction, recordId, 0, null);
    },

    async failure(
      transaction: Transaction,
      recordIds: readonly string[],
      { code, countsAgainstIt, isReceipt = false }: Failure,
    ): Promise<void> {
      for (const recordId of canCount ? recordIds : []) {
        await note(transaction, recordId, code, countsAgainstIt ? ADDS_ONE : LEAVES_IT);
        if (countsAgainstIt) await holdBack(transaction, recordId);
      }
      if (!isReceipt) return;
      const failed = Number((await readStatus(transaction, 'failed_receipts')) ?? 0);
      await writeStatus(transaction, 'failed_receipts', String(failed + recordIds.length));
    },
  };
}
