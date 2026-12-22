import type { Transaction } from '@/storage/database';

import type { Draft, DraftContent, Place, Position, YesOrNo } from './types';

/** The first structure that has a place for the position, and for the count of who declined. */
export const WITH_POSITION = 4;

/** The answers column of a draft. */
interface Given extends DraftContent {
  readonly atHome: YesOrNo | null;
}

/** Every column that the file has. One that could not be changed yet has no position. */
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

/** What changes in a draft while the form is filled in. */
const contentOf = (structure: number, draft: Draft) => {
  const { position, answers, persons, presets, atHome, place, consentAt, updatedAt } = draft;
  const given: Given = { answers, persons, presets, atHome };
  return {
    step: position.page,
    answers: JSON.stringify(given),
    place: place && JSON.stringify(place),
    consent_at: consentAt,
    updated_at: updatedAt,
    ...(structure < WITH_POSITION ? {} : { position: JSON.stringify(position) }),
  };
};

export async function addDraft(
  transaction: Transaction,
  structure: number,
  draft: Draft,
): Promise<void> {
  const columns = {
    record_id: draft.recordId,
    base_rev: draft.baseRev,
    form_version: draft.formVersion,
    created_at: draft.createdAt,
    ...contentOf(structure, draft),
  };
  const names = Object.keys(columns);
  await transaction.run(
    `INSERT INTO draft (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`,
    ...Object.values(columns),
  );
}

/** The one statement that changes a draft. Whose it is, and its version, never change. */
export async function writeDraft(
  transaction: Transaction,
  structure: number,
  draft: Draft,
): Promise<void> {
  const columns = contentOf(structure, draft);
  const set = Object.keys(columns).map((name) => `${name} = ?`);
  await transaction.run(
    `UPDATE draft SET ${set.join(', ')} WHERE record_id = ?`,
    ...Object.values(columns),
    draft.recordId,
  );
}

/**
 * The one statement that removes a draft. It asks nothing, so whoever calls it has made sure, in
 * the same transaction, that this draft may go: Save, and the ways out in `draft-erase.ts`.
 */
export const eraseDraft = (transaction: Transaction, draftId: string): Promise<void> =>
  transaction.run('DELETE FROM draft WHERE record_id = ?', draftId);
