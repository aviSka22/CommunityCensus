import type { Transaction } from './database';
import { toHex } from './hex';
import type { Sha256 } from './ports';

const AT_ONCE = 50;

export interface RevisionId {
  readonly recordId: string;
  readonly rev: number;
}

/** Hashes every stored revision again, and names those whose bytes are not what was saved. */
export async function verifyHashes(
  database: Pick<Transaction, 'all'>,
  sha256: Sha256,
): Promise<{ readonly looked: number; readonly wrong: readonly RevisionId[] }> {
  const wrong: RevisionId[] = [];
  let looked = 0;
  for (let after = 0; ;) {
    const rows = await database.all<{
      row: number;
      recordId: string;
      rev: number;
      bytes: Uint8Array;
      hash: string;
    }>(
      `SELECT rowid AS row, record_id AS recordId, rev, bytes, hash FROM revision
       WHERE rowid > ? ORDER BY rowid LIMIT ${AT_ONCE}`,
      after,
    );
    for (const { row, recordId, rev, bytes, hash } of rows) {
      if (toHex(await sha256(bytes)) !== hash) wrong.push({ recordId, rev });
      after = row;
    }
    looked += rows.length;
    if (rows.length < AT_ONCE) return { looked, wrong };
  }
}
