import type { Transaction } from '@/storage/database';

import type { InFlight } from './in-flight';
import { applyMove } from './moves';
import { readStatus, writeStatus } from './phone-status';
import type { StoreTools } from './tools';
import type { Revision, RevisionHash, VerifiedReceipt } from './types';

/** A household on its way: its newest revision, in the very bytes of Save. */
export type Outgoing = Pick<Revision, 'recordId' | 'rev' | 'hash' | 'bytes'>;

/** How a run that found something to send ended. */
export type Ending = 'all_sent' | 'some_left' | 'sign_in_needed' | 'failed';

/** What the server said beside the receipt. The signature does not cover it. */
export interface Taken {
  readonly to: 'received' | 'held';
  /** The server's word, as it came. */
  readonly answer: string;
  readonly holdReason: string | null;
}

export interface Failure {
  /** The server's code, the check that failed, or why there was no answer. */
  readonly code: string;
  /** Not where the server was busy, or the whole request came to nothing. */
  readonly countsAgainstIt: boolean;
  /** A receipt came, and failed a check. */
  readonly isReceipt?: boolean;
}

/** What the sender alone reads and writes of a member's households. */
export interface Sending {
  /**
   * The oldest that wait, without those of which a change is open. From here on they are in flight,
   * until `letGo`. Nothing is written down: on the storage they stay Saved.
   */
  pick(most: number): Promise<readonly Outgoing[]>;
  /** Their request is over, however it ended. */
  letGo(outgoing: readonly Outgoing[]): void;
  /** Whether a household is in a request, and when it is in none any more. */
  readonly inFlight: Pick<InFlight, 'has' | 'ids' | 'whenSettled'>;
  /** What a receipt for the household is checked against. */
  known(recordId: string): Promise<{
    readonly revisions: readonly RevisionHash[];
    readonly ledgerEpoch: number;
  }>;
  /** The one way out of Saved: the receipt and the new state together, or neither. */
  keep(receipt: VerifiedReceipt, taken: Taken): Promise<void>;
  /** The households stay Saved. Only the attempt is written down. */
  noteFailure(recordIds: readonly string[], failure: Failure): Promise<void>;
  /** After every request, for those who count and show the households. */
  noteRequest(): Promise<void>;
  noteRun(ending: Ending): Promise<void>;
}

/** What an attempt does to the row of failures of one household. */
const ENDS_IT = [0, 0] as const;
const LEAVES_IT = [1, 0] as const;
const ADDS_ONE = [1, 1] as const;

export function createSending(
  { member, now, write, tell }: StoreTools,
  inFlight: InFlight,
): Sending {
  const { database } = member;

  async function noteAttempt(
    transaction: Transaction,
    recordId: string,
    answer: string,
    [kept, added]: readonly [number, number],
  ): Promise<void> {
    // The file of a phone where the change of structure failed still sends its households.
    if (member.structure < 2) return;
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

  return {
    async pick(most) {
      let taken: readonly string[] = [];
      try {
        // It writes nothing. But a change opens in a turn of its own, so in none of its moments is
        // a household both on its way and open to be changed.
        return await write(async (transaction) => {
          const outgoing = await transaction.all<Outgoing>(
            `SELECT record.id AS recordId, revision.rev, revision.hash, revision.bytes
             FROM record JOIN revision
               ON revision.record_id = record.id AND revision.rev = record.latest_rev
             WHERE record.state = 'saved'
               AND NOT EXISTS (SELECT 1 FROM draft WHERE draft.record_id = record.id)
             ORDER BY record.first_saved_at, record.rowid LIMIT ?`,
            most,
          );
          taken = outgoing.map(({ recordId }) => recordId);
          inFlight.take(taken);
          return outgoing;
        });
      } catch (error) {
        inFlight.letGo(taken);
        throw error;
      }
    },
    letGo: (outgoing) => inFlight.letGo(outgoing.map(({ recordId }) => recordId)),
    inFlight,

    async known(recordId) {
      const revisions = await database.all<RevisionHash>(
        'SELECT rev, hash FROM revision WHERE record_id = ? ORDER BY rev',
        recordId,
      );
      return {
        revisions,
        ledgerEpoch: Number((await readStatus(database, 'ledger_epoch')) ?? 1),
      };
    },

    keep: (receipt, { to, answer, holdReason }) =>
      write(async (transaction) => {
        // Read again: a change may have been saved while the request was on its way.
        const [record] = await transaction.all<{ latestRev: number }>(
          `SELECT record.latest_rev AS latestRev
           FROM record JOIN revision ON revision.record_id = record.id
           WHERE record.id = ? AND revision.rev = ? AND revision.hash = ?`,
          receipt.record_id,
          receipt.rev,
          receipt.payload_hash,
        );
        if (record === undefined) throw new Error('A receipt for nothing that is here.');
        await applyMove(transaction, receipt.record_id, to, { kind: 'receipt_verified', receipt });
        await transaction.run(
          `INSERT INTO receipt (record_id, rev, payload_hash, ledger_no, ledger_epoch, server_time,
             key_id, signature, answer, stored_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          receipt.record_id,
          receipt.rev,
          receipt.payload_hash,
          receipt.ledger_no,
          receipt.ledger_epoch,
          receipt.server_time,
          receipt.key_id,
          receipt.signature,
          answer,
          now(),
        );
        await transaction.run(
          'UPDATE record SET received_rev = ?, hold_reason = ?, change_not_sent = ? WHERE id = ?',
          receipt.rev,
          holdReason,
          receipt.rev < record.latestRev ? 1 : 0,
          receipt.record_id,
        );
        await noteAttempt(transaction, receipt.record_id, answer, ENDS_IT);
      }),

    async noteFailure(recordIds, { code, countsAgainstIt, isReceipt = false }) {
      await write(async (transaction) => {
        for (const recordId of recordIds) {
          await noteAttempt(transaction, recordId, code, countsAgainstIt ? ADDS_ONE : LEAVES_IT);
        }
        if (!isReceipt) return;
        const failed = Number((await readStatus(transaction, 'failed_receipts')) ?? 0);
        await writeStatus(transaction, 'failed_receipts', String(failed + recordIds.length));
      });
    },

    async noteRequest() {
      // Only a count for other members' eyes. It is counted again at the next start.
      await member.noteWaiting().catch(() => undefined);
      tell('records');
    },

    noteRun: (ending) =>
      write(async (transaction) => {
        await writeStatus(transaction, 'last_sync_at', now());
        await writeStatus(transaction, 'last_sync_result', ending);
      }),
  };
}
