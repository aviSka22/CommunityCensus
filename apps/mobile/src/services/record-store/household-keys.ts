import { familyKeyOf, type FamilyKey } from '@/services/duplicates/household-key';
import type { Transaction } from '@/storage/database';

import { draftsIn } from './draft-rows';
import { readStatus, writeStatus } from './phone-status';
import type { StoreTools } from './tools';
import type { Draft, DraftContent, Match } from './types';

/**
 * `household_key` only repeats what the drafts and the records say, so that the phone finds two
 * households of one family at once. It is changed in the same transactions as they are.
 */
const COLUMNS = ['record_id', 'kind', 'mobile', 'head_key', 'village_id', 'head_name', 'saved_at'];
const LISTED = COLUMNS.join(', ');
/** The first structure that has it. */
const WITH_KEYS = 6;

/** In the order of the columns. */
type Row = readonly (string | null)[];

interface Household {
  readonly recordId: string;
  readonly villageId: string | null;
  readonly savedAt: string;
}

const rowFor = (
  kind: Match['kind'],
  { recordId, villageId, savedAt }: Household,
  { mobile, headKey, headName }: FamilyKey,
): Row => [recordId, kind, mobile, headKey, villageId, headName, savedAt];

/**
 * Null for a draft in which there is nothing to compare yet, and for the change of a household
 * that was saved: that one stands under what its record says (S16).
 */
function rowOf(draft: Draft): Row | null {
  const key = familyKeyOf(draft);
  if (draft.baseRev > 0 || (key.mobile === null && key.headKey === null)) return null;
  const { recordId, place, createdAt: savedAt } = draft;
  return rowFor('draft', { recordId, villageId: place?.village_id ?? null, savedAt }, key);
}

const add = (transaction: Transaction, rows: string): Promise<void> =>
  transaction.run(
    `INSERT INTO household_key (${LISTED})
     SELECT ${COLUMNS.map((_, at) => `value ->> ${at}`).join(', ')} FROM json_each(?)`,
    rows,
  );

/** At most one row for each household. */
async function put(transaction: Transaction, recordId: string, row: Row | null): Promise<void> {
  await transaction.run('DELETE FROM household_key WHERE record_id = ?', recordId);
  if (row !== null) await add(transaction, JSON.stringify([row]));
}

/** In the transaction that changes a draft. Most answers change nothing here. */
export async function keyDraft(
  transaction: Transaction,
  structure: number,
  before: Draft,
  now: Draft,
): Promise<void> {
  if (structure < WITH_KEYS) return;
  const row = rowOf(now);
  if (JSON.stringify(row) === JSON.stringify(rowOf(before))) return;
  await put(transaction, now.recordId, row);
}

/** In the transaction of Save. The row of the draft becomes that of the household. */
export async function keyRecord(
  transaction: Transaction,
  structure: number,
  household: Household,
  key: FamilyKey,
): Promise<void> {
  if (structure < WITH_KEYS) return;
  await put(transaction, household.recordId, rowFor('record', household, key));
}

/**
 * In the transaction that takes away the draft of a family of which nothing may stay. As with the
 * drafts, only a table that is emptied has all of its pages cleared, so the others are put back.
 */
export async function eraseKey(
  transaction: Transaction,
  structure: number,
  draftId: string,
): Promise<void> {
  if (structure < WITH_KEYS) return;
  const [{ others = '[]' } = {}] = await transaction.all<{ others: string }>(
    `SELECT json_group_array(json_array(${LISTED})) AS others FROM household_key
     WHERE record_id <> ?`,
    draftId,
  );
  await transaction.run('DELETE FROM household_key');
  await add(transaction, others);
}

/**
 * With the bytes of a household goes its number, which only they and this row say (S17). The name
 * and the village stay, so the phone still warns of the family.
 */
export const forgetNumber = (transaction: Transaction, recordId: string): Promise<void> =>
  transaction.run('UPDATE household_key SET mobile = NULL WHERE record_id = ?', recordId);

/** The family asked to be erased (S39): nothing here may say its name any more. */
export const forgetHead = (transaction: Transaction, recordId: string): Promise<void> =>
  transaction.run(
    'UPDATE household_key SET head_name = NULL, head_key = NULL WHERE record_id = ?',
    recordId,
  );

/** The name stands beside a record too. The number is only in the bytes that were saved last. */
const SAVED_BEFORE = `SELECT record.id AS recordId, record.village_id AS villageId,
    record.last_saved_at AS savedAt, record.head_name AS headName,
    CASE WHEN json_valid(CAST(revision.bytes AS TEXT))
      THEN CAST(revision.bytes AS TEXT) ->> '$.answers.mobile' END AS mobile
  FROM record LEFT JOIN revision
    ON revision.record_id = record.id AND revision.rev = record.latest_rev`;
interface SavedBefore extends Household {
  readonly headName: string | null;
  readonly mobile: string | null;
}

/**
 * The households that were on this phone before it had a place for their keys, once. It never
 * keeps the store from opening: at worst the phone does not warn of them, and tries again at the
 * next start.
 */
export async function keyWhatWasHere({ member, write }: StoreTools): Promise<void> {
  if (member.structure < WITH_KEYS) return;
  try {
    if ((await readStatus(member.database, 'household_keys')) === 'made') return;
    await write(async (transaction) => {
      const records = (await transaction.all<SavedBefore>(SAVED_BEFORE)).map((saved) => {
        const answers = { head_name: saved.headName, mobile: saved.mobile };
        return rowFor('record', saved, familyKeyOf({ answers, persons: [] }));
      });
      const drafts = (await draftsIn(transaction)).map(rowOf).filter((row) => row !== null);
      await transaction.run('DELETE FROM household_key');
      await add(transaction, JSON.stringify([...records, ...drafts]));
      await writeStatus(transaction, 'household_keys', 'made');
    });
  } catch {
    // As said above.
  }
}

/**
 * Three at most, for the page shows no more. The likeliest first: the same number, then a
 * household of the same village, then the newest.
 */
const MATCHES = `SELECT other.record_id AS recordId, other.kind, other.head_name AS headName,
    other.mobile, other.village_id AS villageId, other.saved_at AS savedAt, record.reference,
    CASE WHEN other.mobile = ?1 THEN 'mobile' ELSE 'name' END AS because
  FROM household_key AS other LEFT JOIN record ON record.id = other.record_id
  WHERE (other.mobile = ?1 OR other.head_key = ?2) AND other.record_id <> ?3
  ORDER BY because, other.village_id IS ?4 DESC, other.saved_at DESC, other.record_id
  LIMIT 3`;

type Sought = DraftContent & Pick<Draft, 'recordId' | 'place'>;

export interface Matching {
  /**
   * The other households of this member on this phone that have the mobile number of this one, or
   * the name of its head. A household is never found to be itself, also not when it is changed.
   */
  phoneMatches(draft: Sought): Promise<readonly Match[]>;
}

export const createMatching = ({ member }: StoreTools): Matching => ({
  async phoneMatches(draft) {
    if (member.structure < WITH_KEYS) return [];
    const { mobile, headKey } = familyKeyOf(draft);
    const { recordId, place } = draft;
    const villageId = place?.village_id ?? null;
    return member.database.all<Match>(MATCHES, mobile, headKey, recordId, villageId);
  },
});
