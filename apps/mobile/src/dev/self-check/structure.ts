import { localStore } from '@/services/local-store';
import { inTransaction, readStructure } from '@/storage/database';
import { STRUCTURE_VERSION } from '@/storage/migrations/steps';
import type { Connection } from '@/storage/ports';

import { openBeside } from './search';
import type { Action } from './sections';
import { memberFileParts } from './toolchain/phone-parts';
import { WAY_BACK } from './way-back';

/**
 * Does something to the structure of the file of who is signed in, which the app reads when it starts
 * the next time. No other way leads a phone to such a file: it takes another build, and none of them
 * can be had for every change of the structure (S16).
 *
 * There is no button for it. Whoever pressed one could not open the app any more.
 */
function action(
  id: string,
  structure: number,
  work: (connection: Connection, before: number) => Promise<unknown>,
): Action {
  return {
    id: `structure-${id}`,
    words: null,

    async run() {
      const store = localStore.records();
      if (store === null) {
        return [{ id: 'structure', words: 'self_check.stopped', value: 'nobody', ok: false }];
      }
      const connection = await openBeside(memberFileParts, store.memberId);
      try {
        // The app may be writing in the file just now.
        await connection.run('PRAGMA busy_timeout = 5000');
        const before = await readStructure(connection);
        await work(connection, before);
        const now = await readStructure(connection);
        const value = `${before} to ${now}`;
        return [{ id: 'structure', words: 'self_check.structure', value, ok: now === structure }];
      } finally {
        await connection.close();
      }
    },
  };
}

/** Writes into it that it has this structure, and changes nothing else in it. */
const mark = (id: string, structure: number): Action =>
  action(id, structure, (connection) => connection.run(`PRAGMA user_version = ${structure}`));

export const markStructure: readonly Action[] = [
  /** This build must leave such a file alone. */
  mark('newer', STRUCTURE_VERSION + 1),
  /** The newest change is made once more, and fails: what it adds is there already. */
  mark('older', STRUCTURE_VERSION - 1),
  mark('own', STRUCTURE_VERSION),
  /** The newest change is made once more, and comes to its end: nothing of it is there (S17). */
  action('before', WAY_BACK.from - 1, async (connection, before) => {
    if (before !== WAY_BACK.from) return;
    await inTransaction(connection, async (transaction) => {
      for (const statement of WAY_BACK.statements) await transaction.run(statement);
      await transaction.run(`PRAGMA user_version = ${WAY_BACK.from - 1}`);
    });
  }),
];
