import type { Transaction } from '@/storage/database';

import type { VerifiedHeld, VerifiedMarker, VerifiedReceipt, VerifiedResend } from './types';

/** The states of a household on the phone (sync-protocol section 3). */
export type State = 'draft' | 'saved' | 'sending' | 'received' | 'held' | 'secured' | 'trimmed';

/** What a list shows of a household without reading its bytes, as its newest revision says it. */
export interface Shown {
  readonly reference: string;
  readonly formVersion: number;
  readonly headName: string | null;
  readonly villageId: string;
  readonly savedAt: string;
}

/**
 * What has to be shown for a move. What the server says counts where it has signed it, and only the
 * check of the signature makes a verified receipt, marker, instruction or list. The one word that
 * nobody signs is that a held household was released: it changes what the member reads, and nothing
 * about bytes, sending or trimming (sync-protocol section 3).
 */
export type Evidence =
  /** The revision stands on the storage, in the same transaction. */
  | { readonly kind: 'save'; readonly rev: number; readonly shown: Shown }
  | { readonly kind: 'receipt_verified'; readonly receipt: VerifiedReceipt }
  | { readonly kind: 'status_verified'; readonly status: 'released' }
  /** Whether the marker or the instruction covers the receipt is for its reader to say (S17). */
  | { readonly kind: 'marker_verified'; readonly marker: VerifiedMarker }
  | { readonly kind: 'resend_verified'; readonly instruction: VerifiedResend }
  /** The list names the household as it was received. It brings the server's time with it. */
  | { readonly kind: 'held_verified'; readonly held: VerifiedHeld }
  /** The list was asked about the household, and leaves it out. */
  | { readonly kind: 'held_missing'; readonly held: VerifiedHeld };

export interface Move {
  /** Null is a household that is not there yet. */
  readonly from: State | null;
  readonly to: State;
  /** Any one of these. None where no state is written: see `move`. */
  readonly by: readonly Evidence['kind'][];
  readonly trigger: string;
}

/**
 * Every allowed move, in the order of the table. Every other move is refused. The check
 * `tools/checks/move-table` reads these lines, so each move stands on one of its own.
 */
export const MOVES: readonly Move[] = [
  { from: null, to: 'draft', by: [], trigger: 'Add household' },
  { from: 'draft', to: 'saved', by: ['save'], trigger: 'Save' },
  { from: 'saved', to: 'saved', by: ['save'], trigger: 'A change, saved as the next revision' },
  { from: 'saved', to: 'sending', by: [], trigger: 'A sync run picks the record' },
  { from: 'sending', to: 'saved', by: [], trigger: 'No receipt, or one that fails a check' },
  { from: 'sending', to: 'received', by: ['receipt_verified'], trigger: 'A receipt that passes' },
  { from: 'sending', to: 'held', by: ['receipt_verified'], trigger: 'The same, marked held' },
  { from: 'held', to: 'received', by: ['status_verified'], trigger: 'The check-in says released' },
  { from: 'received', to: 'secured', by: ['marker_verified'], trigger: 'A secured marker' },
  { from: 'held', to: 'secured', by: ['marker_verified'], trigger: 'A secured marker' },
  { from: 'secured', to: 'trimmed', by: ['held_verified'], trigger: 'The trim time has passed' },
  { from: 'received', to: 'saved', by: ['resend_verified'], trigger: 'A resend instruction' },
  { from: 'held', to: 'saved', by: ['resend_verified'], trigger: 'A resend instruction' },
  { from: 'secured', to: 'saved', by: ['resend_verified', 'held_missing'], trigger: 'The same' },
];

export class MoveRefused extends Error {
  readonly code = 'move_refused';
  readonly from: State | null;
  readonly to: State;

  constructor(from: State | null, to: State) {
    super(`a household never goes from ${from ?? 'nothing'} to ${to} like this`);
    this.name = 'MoveRefused';
    this.from = from;
    this.to = to;
  }
}

const rowOf = (from: State | null, to: State) =>
  MOVES.find((row) => row.from === from && row.to === to);

export const isAllowed = (from: State | null, to: State): boolean => rowOf(from, to) !== undefined;

/**
 * For the moves that write no state: a draft has no record yet, and what is on its way is known in
 * memory alone, so that an app that was ended has nothing on its way (`in-flight.ts`).
 */
export function move(from: State | null, to: State): void {
  if (rowOf(from, to)?.by.length !== 0) throw new MoveRefused(from, to);
}

/** A household as it stands on the storage. */
interface Standing {
  readonly state: Exclude<State, 'draft' | 'sending'>;
  readonly latestRev: number;
  /** Of the receipt that it was received with. */
  readonly receivedHash: string | null;
  readonly trimAt: string | null;
}

async function standingOf(transaction: Transaction, recordId: string): Promise<Standing | null> {
  const [record] = await transaction.all<Standing>(
    `SELECT state, latest_rev AS latestRev, trim_at AS trimAt,
       (SELECT payload_hash FROM receipt WHERE record_id = record.id AND rev = received_rev LIMIT 1)
         AS receivedHash
     FROM record WHERE id = ?`,
    recordId,
  );
  return record ?? null;
}

const has = async (transaction: Transaction, statement: string, ...values: (string | number)[]) =>
  (await transaction.all(statement, ...values)).length > 0;

/** Whether the evidence is about this very household, whatever kind of evidence the row asks for. */
async function isAbout(
  transaction: Transaction,
  recordId: string,
  here: Standing | null,
  evidence: Evidence,
): Promise<boolean> {
  switch (evidence.kind) {
    case 'save':
      return (
        evidence.rev === (here?.latestRev ?? 0) + 1 &&
        (await has(
          transaction,
          'SELECT rev FROM revision WHERE record_id = ? AND rev = ?',
          recordId,
          evidence.rev,
        ))
      );
    case 'receipt_verified':
      return evidence.receipt.record_id === recordId;
    case 'held_verified':
    case 'held_missing': {
      const { records, server_time: heardAt } = evidence.held;
      const isNamed = records.some(
        (one) => one.record_id === recordId && one.payload_hash === here?.receivedHash,
      );
      const isDue = Date.parse(here?.trimAt ?? '') <= Date.parse(heardAt);
      return isDue && isNamed === (evidence.kind === 'held_verified');
    }
    case 'status_verified':
    case 'marker_verified':
    case 'resend_verified':
      return true;
  }
}

async function writeSaved(
  transaction: Transaction,
  recordId: string,
  isNew: boolean,
  rev: number,
  { reference, formVersion, headName, villageId, savedAt }: Shown,
): Promise<void> {
  if (isNew) {
    await transaction.run(
      `INSERT INTO record (id, reference, state, latest_rev, form_version, head_name, village_id,
         first_saved_at, last_saved_at) VALUES (?, ?, 'saved', ?, ?, ?, ?, ?, ?)`,
      recordId,
      reference,
      rev,
      formVersion,
      headName,
      villageId,
      savedAt,
      savedAt,
    );
    return;
  }
  // The reference stays, and with it the time of the first Save: the oldest household goes first.
  await transaction.run(
    `UPDATE record SET state = 'saved', latest_rev = ?, form_version = ?, head_name = ?,
       village_id = ?, last_saved_at = ? WHERE id = ?`,
    rev,
    formVersion,
    headName,
    villageId,
    savedAt,
    recordId,
  );
}

/**
 * The one place that writes the state of a household, inside the transaction of whoever has the
 * evidence. The move is made as the table has it, or nothing is written and `MoveRefused` is thrown,
 * which takes with it all that the transaction wrote.
 */
export async function applyMove(
  transaction: Transaction,
  recordId: string,
  to: State,
  evidence: Evidence,
): Promise<void> {
  const here = await standingOf(transaction, recordId);
  let from: State | null = here?.state ?? null;
  if (here === null) {
    const isDraft = 'SELECT record_id FROM draft WHERE record_id = ?';
    if (await has(transaction, isDraft, recordId)) from = 'draft';
  } else if (from === 'saved' && evidence.kind === 'receipt_verified') {
    // It is the answer to a request, and what is in a request stands on the storage as Saved.
    from = 'sending';
  }
  const isMade = rowOf(from, to)?.by.includes(evidence.kind) === true;
  if (!isMade || !(await isAbout(transaction, recordId, here, evidence))) {
    throw new MoveRefused(from, to);
  }
  if (evidence.kind === 'save') {
    await writeSaved(transaction, recordId, here === null, evidence.rev, evidence.shown);
  } else {
    await transaction.run('UPDATE record SET state = ? WHERE id = ?', to, recordId);
  }
}
