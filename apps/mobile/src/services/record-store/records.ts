import type { Database } from '@/storage/database';
import { countWaiting } from '@/storage/member-files';
import type { Sha256 } from '@/storage/ports';
import { verifyHashes } from '@/storage/verify-hashes';

import { contentOf } from './content';
import type { RecordContent, Revision, SavedRecord } from './types';

/** What is read of the households that are saved. Nothing here writes. */
export interface Records {
  getRecord(recordId: string): Promise<SavedRecord | null>;
  /** The newest first. */
  listRecords(): Promise<readonly SavedRecord[]>;
  /** Saved households without a receipt. */
  countWaiting(): Promise<number>;
  /** Those of them that the server has refused so often that they are tried once an hour. */
  countStuck(): Promise<number>;
  countByState(): Promise<Readonly<Record<SavedRecord['state'], number>>>;
  readRevision(recordId: string, rev: number): Promise<Revision | null>;
  /** What its newest revision says. Null where the phone holds none of it any more (S17). */
  readContent(recordId: string): Promise<RecordContent | null>;
  verifyAllHashes(): ReturnType<typeof verifyHashes>;
}

const REVISIONS = `SELECT record_id AS recordId, rev, bytes, hash, form_version AS formVersion,
  saved_at AS savedAt FROM revision`;
const RECORDS = `SELECT id, reference, state, latest_rev AS latestRev, head_name AS headName,
  village_id AS villageId, first_saved_at AS firstSavedAt, last_saved_at AS lastSavedAt FROM record`;

export const createRecords = (database: Database, sha256: Sha256): Records => ({
  async getRecord(recordId) {
    const [row] = await database.all<SavedRecord>(`${RECORDS} WHERE id = ?`, recordId);
    return row ?? null;
  },
  listRecords: () =>
    database.all<SavedRecord>(`${RECORDS} ORDER BY first_saved_at DESC, rowid DESC`),
  countWaiting: () => countWaiting(database),
  async countStuck() {
    const [row] = await database.all<{ stuck: number }>(
      "SELECT count(*) AS stuck FROM record WHERE state = 'saved' AND stuck = 1",
    );
    return row?.stuck ?? 0;
  },
  async countByState() {
    const rows = await database.all<{ state: SavedRecord['state']; count: number }>(
      'SELECT state, count(*) AS count FROM record GROUP BY state',
    );
    const counts = { saved: 0, received: 0, held: 0, secured: 0, trimmed: 0 };
    for (const { state, count } of rows) counts[state] = count;
    return counts;
  },
  async readRevision(recordId, rev) {
    const [row] = await database.all<Revision>(
      `${REVISIONS} WHERE record_id = ? AND rev = ?`,
      recordId,
      rev,
    );
    return row ?? null;
  },
  async readContent(recordId) {
    const [newest] = await database.all<Revision>(
      `${REVISIONS} WHERE record_id = ? ORDER BY rev DESC LIMIT 1`,
      recordId,
    );
    return newest === undefined ? null : contentOf(sha256, newest);
  },
  verifyAllHashes: () => verifyHashes(database, sha256),
});
