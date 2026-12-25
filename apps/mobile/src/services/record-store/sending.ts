import type { Transaction } from '@/storage/database';
import type { SendableFile } from '@/storage/lending';
import type { Sha256 } from '@/storage/ports';

import { anHourAfter, createAttempts, type Failure } from './attempts';
import { hashOf } from './hash';
import type { InFlight } from './in-flight';
import { ledgerIn, type KnownLedger } from './known-ledger';
import { applyMove } from './moves';
import { writeStatus } from './phone-status';
import type { StoreTools } from './tools';
import type { Revision, RevisionHash, VerifiedReceipt } from './types';

export type { Failure } from './attempts';

/**
 * A household on its way: its newest revision, in the very bytes of Save. Of one that the server has
 * lost, the revision that it had.
 */
export type Outgoing = Pick<Revision, 'recordId' | 'rev' | 'hash' | 'bytes'>;

/** What a request may hold beside a number of households, and what it leaves out. */
export interface Limits {
  /** The most bytes of all households together. One household always goes, however large. */
  readonly bytes?: number;
  /** Those that this run has tried. Each is tried once in a run (PA-51). */
  readonly except?: ReadonlySet<string>;
}

/**
 * How a run that found something to send ended. `certificate_date`: no connection could be made,
 * and the date of this phone is wrong (PA-51).
 */
export type Ending = 'all_sent' | 'some_left' | 'sign_in_needed' | 'failed' | 'certificate_date';

/** What the server said beside the receipt. The signature does not cover it. */
export interface Taken {
  readonly to: 'received' | 'held';
  /** The server's word, as it came. */
  readonly answer: string;
  readonly holdReason: string | null;
}

/** What the engine knows beyond one run. Each is a row of `phone_status` (docs/data-dictionary.md). */
export type Noted =
  | 'batch_size'
  | 'wait_step'
  | 'next_run_at'
  | 'sync_paused'
  | 'last_run_at'
  | 'last_run_result'
  | 'app_left_at'
  | 'last_checkin_at'
  | 'sending_on_credential'
  | 'held_to_list';
export type Notes = Readonly<Partial<Record<Noted, string>>>;

/** What the sender alone reads and writes of a member's households. */
export interface Sending {
  /**
   * The oldest that wait, without those of which a change is open and the stuck ones before their
   * hour. From here on they are in flight, until `letGo`. Nothing is written down: on the storage
   * they stay Saved.
   */
  pick(most: number, limits?: Limits): Promise<readonly Outgoing[]>;
  /** Whether its bytes are still the ones that Save wrote. Damaged ones are never sent. */
  isWhole(outgoing: Outgoing): Promise<boolean>;
  /** Their request is over, however it ended. */
  letGo(outgoing: readonly Outgoing[]): void;
  /** Whether a household is in a request, and when it is in none any more. */
  readonly inFlight: Pick<InFlight, 'has' | 'ids' | 'whenSettled'>;
  /** What a receipt for the household is checked against. */
  known(recordId: string): Promise<KnownLedger & { readonly revisions: readonly RevisionHash[] }>;
  /** The one way out of Saved: the receipt and the new state together, or neither. */
  keep(receipt: VerifiedReceipt, taken: Taken): Promise<void>;
  /** The households stay Saved. Only the attempt is written down. */
  noteFailure(recordIds: readonly string[], failure: Failure): Promise<void>;
  /** After every request, for those who count and show the households. */
  noteRequest(): Promise<void>;
  noteRun(ending: Ending): Promise<void>;
  /** When the first of those that are stuck may be tried again. Null where none waits for it. */
  nextDue(): Promise<string | null>;
  /** The newest time of the server that stands in a receipt here. */
  serverTime(): Promise<string | null>;
  /** What the engine has written down here. */
  notes(): Promise<Notes>;
  /** Null takes a note away. */
  note(notes: Readonly<Partial<Record<Noted, string | null>>>): Promise<void>;
}

const NOTED: Readonly<Record<Noted, true>> = {
  batch_size: true,
  wait_step: true,
  next_run_at: true,
  sync_paused: true,
  last_run_at: true,
  last_run_result: true,
  app_left_at: true,
  last_checkin_at: true,
  sending_on_credential: true,
  held_to_list: true,
};

/** Saved, and no change of it is open. The rows of `record` are in the order of the first Saves. */
const WAITS = `record.state = 'saved'
  AND NOT EXISTS (SELECT 1 FROM draft WHERE draft.record_id = record.id)`;
/** The drafts of a file that was set aside stay in it, so nobody can end a change there any more. */
const WAITS_IN_KEPT = "record.state = 'saved'";
/**
 * A time more than an hour ahead was written before the phone's clock went back, and holds nothing.
 */
const BEFORE_ITS_HOUR = `record.stuck = 1 AND EXISTS (SELECT 1 FROM sync_attempt
  WHERE sync_attempt.record_id = record.id AND next_attempt_at > ? AND next_attempt_at <= ?)`;

/**
 * The first structure that says which revision goes again of a household that the server has lost,
 * and under which number of the ledger its later word on a household came (S17).
 */
const WITH_CHECKIN = 7;
/** Below it, one that is Saved and was received before is always one that goes again. */
const goesAgain = (structure: number) => (structure < WITH_CHECKIN ? 'received_rev' : 'resend_rev');

/** What waits, and how large each one is: SQLite knows that without reading the bytes. */
const waiting = (structure: number, where: string) => `SELECT record.id AS recordId,
    revision.rev AS rev, length(revision.bytes) AS size
  FROM record JOIN revision ON revision.record_id = record.id
    AND revision.rev = coalesce(record.${goesAgain(structure)}, record.latest_rev)
  WHERE ${where} ORDER BY record.first_saved_at, record.rowid LIMIT ?`;
const REVISION =
  'SELECT record_id AS recordId, rev, hash, bytes FROM revision WHERE record_id = ? AND rev = ?';

/** A server that finds a household after all can answer with the very receipt that stands here. */
async function standsHere(from: Transaction, receipt: VerifiedReceipt): Promise<boolean> {
  const same = await from.all(
    `SELECT 1 FROM receipt WHERE record_id = ? AND ledger_epoch = ? AND ledger_no = ?
       AND rev = ? AND payload_hash = ?`,
    receipt.record_id,
    receipt.ledger_epoch,
    receipt.ledger_no,
    receipt.rev,
    receipt.payload_hash,
  );
  return same.length > 0;
}

interface Waiting {
  readonly recordId: string;
  readonly rev: number;
  readonly size: number;
}

/** The first of them, up to the limits. */
function fitting(rows: readonly Waiting[], most: number, { bytes, except }: Limits) {
  const chosen: Waiting[] = [];
  let left = bytes ?? Infinity;
  for (const one of rows) {
    if (except?.has(one.recordId) === true) continue;
    left -= one.size;
    if (chosen.length === most || (chosen.length > 0 && left < 0)) break;
    chosen.push(one);
  }
  return chosen;
}

export function createSending(
  { member, now, write, tell }: StoreTools<SendableFile>,
  inFlight: InFlight,
  sha256: Sha256,
  isKept = false,
): Sending {
  const { database, structure } = member;
  const waits = isKept ? WAITS_IN_KEPT : WAITS;
  const attempts = createAttempts({ member, now });

  const untilItsHour = () => [now(), anHourAfter(now())] as const;

  /**
   * Where the first answer was lost, the word that the server has let a household go can be here
   * before the answer that holds it. It comes only once, so nothing would let it go later.
   */
  async function asItIsNow(
    transaction: Transaction,
    { record_id: recordId, ledger_no: ledgerNo }: VerifiedReceipt,
    taken: Taken,
  ): Promise<Taken> {
    if (taken.to !== 'held' || structure < WITH_CHECKIN) return taken;
    const released = await transaction.all(
      `SELECT id FROM record
       WHERE id = ? AND server_status = 'released' AND server_status_ledger_no > ?`,
      recordId,
      ledgerNo,
    );
    return released.length === 0 ? taken : { ...taken, to: 'received', holdReason: null };
  }

  return {
    async pick(most, limits = {}) {
      const { canCount } = attempts;
      const where = canCount ? `${waits} AND NOT (${BEFORE_ITS_HOUR})` : waits;
      const asked = most + (limits.except?.size ?? 0);
      let taken: readonly string[] = [];
      try {
        // It writes nothing. But a change opens in a turn of its own, so in none of its moments is
        // a household both on its way and open to be changed.
        return await write(async (transaction) => {
          const values = canCount ? [...untilItsHour(), asked] : [asked];
          const rows = await transaction.all<Waiting>(waiting(structure, where), ...values);
          const outgoing: Outgoing[] = [];
          for (const { recordId, rev } of fitting(rows, most, limits)) {
            outgoing.push(...(await transaction.all<Outgoing>(REVISION, recordId, rev)));
          }
          taken = outgoing.map(({ recordId }) => recordId);
          inFlight.take(taken);
          return outgoing;
        });
      } catch (error) {
        inFlight.letGo(taken);
        throw error;
      }
    },
    isWhole: async ({ bytes, hash }) => (await hashOf(sha256, bytes)) === hash,
    letGo: (outgoing) => inFlight.letGo(outgoing.map(({ recordId }) => recordId)),
    inFlight,

    async known(recordId) {
      const revisions = await database.all<RevisionHash>(
        'SELECT rev, hash FROM revision WHERE record_id = ? ORDER BY rev',
        recordId,
      );
      return { revisions, ...(await ledgerIn(database)) };
    },

    keep: (receipt, taken) =>
      write(async (transaction) => {
        const { to, answer, holdReason } = await asItIsNow(transaction, receipt, taken);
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
        if (!(await standsHere(transaction, receipt))) {
          await transaction.run(
            `INSERT INTO receipt (record_id, rev, payload_hash, ledger_no, ledger_epoch,
               server_time, key_id, signature, answer, stored_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        }
        await transaction.run(
          'UPDATE record SET received_rev = ?, hold_reason = ?, change_not_sent = ? WHERE id = ?',
          receipt.rev,
          holdReason,
          receipt.rev < record.latestRev ? 1 : 0,
          receipt.record_id,
        );
        if (structure >= WITH_CHECKIN) {
          await transaction.run(
            'UPDATE record SET resend_rev = NULL WHERE id = ?',
            receipt.record_id,
          );
        }
        await attempts.success(transaction, receipt.record_id, answer);
      }),

    noteFailure: (recordIds, failure) =>
      write((transaction) => attempts.failure(transaction, recordIds, failure)),

    async noteRequest() {
      // Only a count for other members' eyes. It is counted again at the next start.
      await member.noteWaiting().catch(() => undefined);
      tell('records');
    },

    noteRun: (ending) =>
      write(async (transaction) => {
        await writeStatus(transaction, 'last_run_at', now());
        await writeStatus(transaction, 'last_run_result', ending);
      }),

    async nextDue() {
      if (!attempts.canCount) return null;
      const [first] = await database.all<{ due: string | null }>(
        `SELECT min(next_attempt_at) AS due FROM sync_attempt
         JOIN record ON record.id = sync_attempt.record_id
         WHERE ${waits} AND record.stuck = 1 AND next_attempt_at > ? AND next_attempt_at <= ?`,
        ...untilItsHour(),
      );
      return first?.due ?? null;
    },

    async serverTime() {
      const [newest] = await database.all<{ time: string | null }>(
        'SELECT max(server_time) AS time FROM receipt',
      );
      return newest?.time ?? null;
    },

    async notes() {
      const rows = await database.all<{ key: string; value: string }>(
        "SELECT key, value FROM phone_status WHERE value <> ''",
      );
      return Object.fromEntries(
        rows.filter(({ key }) => key in NOTED).map(({ key, value }) => [key, value]),
      );
    },
    note: (notes) =>
      write(async (transaction) => {
        // No row of a member's file is ever removed, so what is taken away stands there empty.
        for (const [key, value] of Object.entries(notes)) {
          await writeStatus(transaction, key, value ?? '');
        }
      }),
  };
}
