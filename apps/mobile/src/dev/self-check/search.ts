import { localStore } from '@/services/local-store';
import { unlock } from '@/storage/database';
import type { DatabaseKeys } from '@/storage/key-manager';
import { currentName } from '@/storage/member-files';
import type { Connection, Storage } from '@/storage/ports';

import type { Action } from './sections';
import { memberFileParts } from './toolchain/phone-parts';

/**
 * What the flow `decline` types into a form before the family says No (S13). No fixture has either,
 * and `e2e/form/given.ts` has the same two: neither may stand in an address or in a log.
 */
export const MARKER: readonly string[] = ['Quercus Marker', '0707070707'];

export interface MemberFileParts {
  readonly storage: Storage;
  readonly keys: Pick<DatabaseKeys, 'find'>;
}

/** The members of a test build have one file each. After one was set aside this fails, and says so. */
const FIRST_FILE = 1;

/** A connection of its own beside the one that the app writes with. */
export async function openBeside({ storage, keys }: MemberFileParts, memberId: string) {
  const key = await keys.find(memberId, FIRST_FILE);
  if (key === null) throw new Error('There is no key.');
  const connection = await storage.open(currentName(memberId));
  try {
    await unlock(connection, key);
    return connection;
  } catch (error) {
    await connection.close();
    throw error;
  }
}

/**
 * Looks for these words in every column of every table, also within the bytes of a record, and
 * counts the values in which one of them stands.
 */
export async function searchIn(from: Pick<Connection, 'all'>, words: readonly string[]) {
  const tables = await from.all<{ name: string }>(
    "SELECT name FROM sqlite_schema WHERE type = 'table'",
  );
  let [columns, hits] = [0, 0];
  for (const { name: table } of tables) {
    for (const { name } of await from.all<{ name: string }>(`PRAGMA table_info("${table}")`)) {
      const stands = words.map(() => `instr(CAST("${name}" AS BLOB), CAST(? AS BLOB)) > 0`);
      const [found] = await from.all<{ hits: number }>(
        `SELECT count(*) AS hits FROM "${table}" WHERE ${stands.join(' OR ')}`,
        ...words,
      );
      columns += 1;
      hits += found?.hits ?? 0;
    }
  }
  return { columns, hits };
}

/** The search of S13: what a family said that did not agree stands nowhere in the member's file. */
export const searchForMarker: Action = {
  id: 'search',
  words: 'self_check.search',

  async run() {
    const store = localStore.records();
    if (store === null) {
      return [{ id: 'search-stopped', words: 'self_check.stopped', value: 'nobody', ok: false }];
    }
    const connection = await openBeside(memberFileParts, store.memberId);
    try {
      const { columns, hits } = await searchIn(connection, MARKER);
      return [
        { id: 'search-columns', words: 'self_check.search_columns', value: `${columns}`, ok: null },
        { id: 'search-hits', words: 'self_check.search_hits', value: `${hits}`, ok: null },
      ];
    } finally {
      await connection.close();
    }
  },
};
