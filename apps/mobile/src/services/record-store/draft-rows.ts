import type { Transaction } from '@/storage/database';

import type { Draft, DraftContent, Place, Position, YesOrNo } from './types';

/** The answers column of a draft. */
export interface Given extends DraftContent {
  readonly atHome: YesOrNo | null;
}

/** Every column that this file's structure has. One before 4 has no position. */
interface DraftRow {
  readonly record_id: string;
  readonly base_rev: number;
  readonly form_version: number;
  readonly step: string;
  readonly answers: string;
  readonly place: string | null;
  readonly consent_at: string | null;
  readonly created_at: string;
  readonly updated_at: string;
  readonly position?: string | null;
}

export const atBeginningOf = (page: string): Position => ({ page, person: null, code: null });

function asDraft(row: DraftRow): Draft {
  const { step, place, position = null } = row;
  return {
    recordId: row.record_id,
    baseRev: row.base_rev,
    formVersion: row.form_version,
    // Of a draft that was last written before there was a position, only the page is known.
    position: position === null ? atBeginningOf(step) : (JSON.parse(position) as Position),
    step,
    ...(JSON.parse(row.answers) as Given),
    place: place === null ? null : (JSON.parse(place) as Place),
    consentAt: row.consent_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

type Reading = Pick<Transaction, 'all'>;

export async function draftIn(from: Reading, draftId: string): Promise<Draft | null> {
  const [row] = await from.all<DraftRow>('SELECT * FROM draft WHERE record_id = ?', draftId);
  return row === undefined ? null : asDraft(row);
}

/** The newest first. */
export async function draftsIn(from: Reading): Promise<readonly Draft[]> {
  const rows = await from.all<DraftRow>('SELECT * FROM draft ORDER BY created_at DESC, rowid DESC');
  return rows.map(asDraft);
}

/**
 * The one statement that removes a draft. It asks nothing, so whoever calls it has made sure, in
 * the same transaction, that this draft may go: Save, and the ways out in `draft-erase.ts`.
 */
export const eraseDraft = (transaction: Transaction, draftId: string): Promise<void> =>
  transaction.run('DELETE FROM draft WHERE record_id = ?', draftId);
