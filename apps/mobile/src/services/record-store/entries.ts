import { WAITS, type OpenMember } from '@/storage/member-files';

import type { SavedRecord } from './types';

/** What stands beside the state of a saved household, as it is in its row. */
export interface Marks {
  readonly state: SavedRecord['state'];
  /** The server took it for its leader, and has not said since that it is released (PA-34). */
  readonly isHeld: boolean;
  readonly isStuck: boolean;
  readonly isChangeNotSent: boolean;
  /** The server's later word on it, as it came (S17). */
  readonly serverStatus: string | null;
}

/** A saved household as a list shows it, without its bytes. */
export interface ListedRecord extends Marks {
  readonly id: string;
  readonly reference: string;
  /** Null of a family that was erased, also while its name still waits here to be trimmed (S17). */
  readonly headName: string | null;
  readonly villageId: string;
  readonly firstSavedAt: string;
}

/** One saved household by itself. */
export interface OneRecord extends ListedRecord {
  /** Of its newest revision. */
  readonly lastSavedAt: string;
  /** A change of it is open, so it is not sent until that is saved or given up (S16). */
  readonly isOpen: boolean;
}

/** Where a page of a list ends. Two households can be of one second, so the ID counts too. */
export interface Cursor {
  readonly at: string;
  readonly id: string;
}

/** How the sending of a household that waits has gone. */
export interface Attempts {
  readonly count: number;
  /** The code of what came back last. */
  readonly lastAnswer: string;
  /** Where it waits for an hour of its own (S16). */
  readonly nextAt: string | null;
}

export interface WaitingRecord extends ListedRecord {
  /** A change of it is open, so it is not sent until that is saved (S16). */
  readonly isOpen: boolean;
  /** Null where it was not tried yet. */
  readonly attempts: Attempts | null;
}

/**
 * What lists and counts read of the saved households. Nothing here writes, and nothing reads the
 * bytes of a record. One of which a change is open is left to the list of drafts, but it waits.
 */
export interface EntryQueries {
  /** How many there are of each kind. */
  countByMarks(): Promise<readonly (Marks & { readonly count: number })[]>;
  /** The newest first: those of these kinds, from behind the cursor on. */
  list(
    kinds: readonly Marks[],
    after: Cursor | null,
    most: number,
  ): Promise<readonly ListedRecord[]>;
  /** Null where the file has no saved household with this ID. */
  get(id: string): Promise<OneRecord | null>;
  /** Those of these households that are saved in this file. */
  whichAreHere(ids: readonly string[]): Promise<ReadonlySet<string>>;
  /** The oldest first, as they are sent. */
  listWaiting(): Promise<readonly WaitingRecord[]>;
  oldestWaitingAt(): Promise<string | null>;
  /**
   * The server's own time when it was last heard: in the newest receipt, or at the last check-in
   * where that is later (S17). Null before the first. The phone's clock may be wrong.
   */
  lastHeardAt(): Promise<string | null>;
}

const HELD = `(record.state = 'held'
  OR (record.hold_reason IS NOT NULL AND record.server_status IS NOT 'released'))`;
const IS_OPEN = 'EXISTS (SELECT 1 FROM draft WHERE draft.record_id = record.id)';
const LISTED = `record.id, record.reference, record.state, record.head_name, record.village_id,
  record.first_saved_at, ${HELD} AS held, record.stuck, record.change_not_sent,
  record.server_status`;
/** No column of a structure that this file could not be brought to is ever asked for. */
const WITH_ATTEMPTS = 2;

interface MarkRow {
  readonly state: SavedRecord['state'];
  readonly held: 0 | 1;
  readonly stuck: 0 | 1;
  readonly change_not_sent: 0 | 1;
  readonly server_status: string | null;
}
interface ListedRow extends MarkRow {
  readonly id: string;
  readonly reference: string;
  readonly head_name: string | null;
  readonly village_id: string;
  readonly first_saved_at: string;
}

const marksIn = (row: MarkRow): Marks => ({
  state: row.state,
  isHeld: row.held === 1,
  isStuck: row.stuck === 1,
  isChangeNotSent: row.change_not_sent === 1,
  serverStatus: row.server_status,
});
const listed = (row: ListedRow): ListedRecord => ({
  ...marksIn(row),
  id: row.id,
  reference: row.reference,
  headName: row.server_status === 'erased' ? null : row.head_name,
  villageId: row.village_id,
  firstSavedAt: row.first_saved_at,
});

export function createEntryQueries({
  database,
  structure,
}: Pick<OpenMember, 'database' | 'structure'>): EntryQueries {
  const first = async (statement: string) =>
    (await database.all<{ at: string | null }>(statement))[0]?.at ?? null;

  return {
    async countByMarks() {
      const rows = await database.all<MarkRow & { count: number }>(
        `SELECT record.state, ${HELD} AS held, stuck, change_not_sent, server_status,
           count(*) AS count
         FROM record WHERE NOT ${IS_OPEN} GROUP BY 1, 2, 3, 4, 5`,
      );
      return rows.map((row) => ({ ...marksIn(row), count: row.count }));
    },

    async list(kinds, after, most) {
      if (kinds.length === 0) return [];
      const isOneOfThem = kinds.map(
        () =>
          '(state = ? AND held = ? AND stuck = ? AND change_not_sent = ? AND server_status IS ?)',
      );
      const values = kinds.flatMap(
        ({ state, isHeld, isStuck, isChangeNotSent, serverStatus }) =>
          [state, Number(isHeld), Number(isStuck), Number(isChangeNotSent), serverStatus] as const,
      );
      const isBehind = after === null ? '' : 'AND (first_saved_at, id) < (?, ?)';
      const rows = await database.all<ListedRow>(
        `SELECT * FROM (SELECT ${LISTED} FROM record WHERE NOT ${IS_OPEN})
         WHERE (${isOneOfThem.join(' OR ')}) ${isBehind}
         ORDER BY first_saved_at DESC, id DESC LIMIT ?`,
        ...values,
        ...(after === null ? [] : [after.at, after.id]),
        most,
      );
      return rows.map(listed);
    },

    async get(id) {
      const [row] = await database.all<
        ListedRow & { readonly last_saved_at: string; readonly is_open: 0 | 1 }
      >(`SELECT ${LISTED}, last_saved_at, ${IS_OPEN} AS is_open FROM record WHERE id = ?`, id);
      if (row === undefined) return null;
      return { ...listed(row), lastSavedAt: row.last_saved_at, isOpen: row.is_open === 1 };
    },

    async whichAreHere(ids) {
      if (ids.length === 0) return new Set();
      const rows = await database.all<{ id: string }>(
        `SELECT id FROM record WHERE id IN (${ids.map(() => '?').join(', ')})`,
        ...ids,
      );
      return new Set(rows.map(({ id }) => id));
    },

    async listWaiting() {
      const hasAttempts = structure >= WITH_ATTEMPTS;
      const rows = await database.all<
        ListedRow & {
          readonly is_open: 0 | 1;
          readonly attempts: number | null;
          readonly last_answer: string | null;
          readonly next_attempt_at: string | null;
        }
      >(
        `SELECT ${LISTED}, ${IS_OPEN} AS is_open,
           ${hasAttempts ? 'attempts, last_answer, next_attempt_at' : 'NULL AS attempts'}
         FROM record ${hasAttempts ? 'LEFT JOIN sync_attempt ON sync_attempt.record_id = record.id' : ''}
         WHERE ${WAITS} ORDER BY record.first_saved_at, record.rowid`,
      );
      return rows.map((row) => ({
        ...listed(row),
        isOpen: row.is_open === 1,
        attempts:
          row.attempts === null || row.last_answer === null
            ? null
            : { count: row.attempts, lastAnswer: row.last_answer, nextAt: row.next_attempt_at },
      }));
    },

    oldestWaitingAt: () => first(`SELECT min(first_saved_at) AS at FROM record WHERE ${WAITS}`),
    lastHeardAt: () =>
      first(`SELECT nullif(max(at), '') AS at FROM (
        SELECT max(server_time) AS at FROM receipt
        UNION ALL SELECT value FROM phone_status WHERE key = 'server_time')`),
  };
}
