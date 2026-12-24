import type { Transaction } from '@/storage/database';
import { StorageError, type Value } from '@/storage/ports';

import type {
  Draft,
  DraftContent,
  DraftLocation,
  OnlineCheck,
  Place,
  Position,
  YesOrNo,
} from './types';

/** The first structure that has a place for the position, and for the count of who declined. */
export const WITH_POSITION = 4;
/** The first structure that has a place for the location, and for what the server said. */
const WITH_LOCATION = 6;

/** The answers column of a draft. */
interface Given extends DraftContent {
  readonly atHome: YesOrNo | null;
}

/** Every column that the file has. One that could not be changed yet has not all of them. */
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
  readonly location?: string | null;
  readonly online_check?: string | null;
}

export const atBeginningOf = (page: string): Position => ({ page, person: null, code: null });

function asDraft(row: DraftRow): Draft {
  const { step, place, position = null, location = null, online_check: online = null } = row;
  return {
    recordId: row.record_id,
    baseRev: row.base_rev,
    formVersion: row.form_version,
    // Of a draft that was last written before there was a position, only the page is known.
    position: position === null ? atBeginningOf(step) : (JSON.parse(position) as Position),
    step,
    ...(JSON.parse(row.answers) as Given),
    place: place === null ? null : (JSON.parse(place) as Place),
    location: location === null ? null : (JSON.parse(location) as DraftLocation),
    onlineCheck: online === null ? null : (JSON.parse(online) as OnlineCheck),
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
  const { position, answers, persons, presets, atHome, place, location, onlineCheck } = draft;
  const given: Given = { answers, persons, presets, atHome };
  return {
    step: position.page,
    answers: JSON.stringify(given),
    place: place && JSON.stringify(place),
    consent_at: draft.consentAt,
    updated_at: draft.updatedAt,
    ...(structure < WITH_POSITION ? {} : { position: JSON.stringify(position) }),
    ...(structure < WITH_LOCATION
      ? {}
      : {
          location: location && JSON.stringify(location),
          online_check: onlineCheck && JSON.stringify(onlineCheck),
        }),
  };
};

/** Every value of one row, by the name of its column. */
type Columns = Readonly<Record<string, Value>>;

async function insertRow(transaction: Transaction, columns: Columns): Promise<void> {
  const names = Object.keys(columns);
  await transaction.run(
    `INSERT INTO draft (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`,
    ...Object.values(columns),
  );
}

export const addDraft = (
  transaction: Transaction,
  structure: number,
  draft: Draft,
): Promise<void> =>
  insertRow(transaction, {
    record_id: draft.recordId,
    base_rev: draft.baseRev,
    form_version: draft.formVersion,
    created_at: draft.createdAt,
    ...contentOf(structure, draft),
  });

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
 * Removes the draft of a household that is saved: what it says stands in the record. This and
 * `eraseEveryWord` are all that removes a draft. Neither asks anything, so whoever calls it has
 * made sure, in the same transaction, that this draft may go.
 */
export const eraseDraft = (transaction: Transaction, draftId: string): Promise<void> =>
  transaction.run('DELETE FROM draft WHERE record_id = ?', draftId);

/**
 * Removes the draft of a family of which nothing may stay, for the ways out in `draft-erase.ts`.
 * SQLite overwrites what it removes. But while forms grow it moves them from one page of the file
 * to another, and what it moved still stands where it was. Only a table that is emptied has all of
 * its pages cleared, so the other drafts are taken out too and put back as they stood.
 */
export async function eraseEveryWord(transaction: Transaction, draftId: string): Promise<void> {
  const others = () =>
    transaction.all<Columns>(
      'SELECT rowid, * FROM draft WHERE record_id <> ? ORDER BY rowid',
      draftId,
    );
  const before = await others();
  await transaction.run('DELETE FROM draft');
  for (const row of before) await insertRow(transaction, row);
  // Nobody gave these up. If one did not stand as it did before, all of this would be undone.
  if (JSON.stringify(await others()) !== JSON.stringify(before)) throw new StorageError(null);
}
