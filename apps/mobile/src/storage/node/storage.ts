import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { IN_MEMORY, StorageError, type Connection, type Storage } from '../ports';

/**
 * Real SQLite files without a phone, for tests. Node's SQLite has no cipher, so this stands in for
 * what the app can see of one: `cipher_version` answers, and a file opens only with the key that
 * it was made with. The key's mark is in the file's own header, so it goes wherever the file goes.
 */
export function nodeStorage(folder: string, { cipher = true } = {}): Storage {
  return {
    open: (name) =>
      telling(() => {
        const database = new DatabaseSync(name === IN_MEMORY ? name : join(folder, name));
        const mark = () => number(database, 'application_id');
        /** Null until the first read shows whether the key is right. */
        let isRight: boolean | null = null;
        let key: number | null = null;

        function rows(statement: string, values: Parameters<Connection['all']>[1][]): object[] {
          const given = /^PRAGMA key = "x'([0-9a-f]{64})'"$/.exec(statement)?.[1];
          if (given !== undefined) {
            key = createHash('sha256').update(given).digest().readUInt32BE() >>> 1;
            return [];
          }
          if (statement === 'PRAGMA cipher_version') {
            return cipher ? [{ cipher_version: 'stand-in of the tests' }] : [];
          }
          if (cipher && isRight === null && !/^PRAGMA (synchronous|fullfsync)/.test(statement)) {
            if (key !== null && number(database, 'page_count') === 0) {
              database.exec(`PRAGMA application_id = ${key}`);
            }
            isRight = mark() === (key ?? 0);
          }
          if (isRight === false) throw Object.assign(new Error(), { errcode: 26 });
          return database
            .prepare(statement)
            .all(...values.map((value) => value ?? null)) as object[];
        }
        const connection: Connection = {
          all: <Row extends object>(
            statement: string,
            ...values: Parameters<Connection['all']>[1][]
          ) => telling(() => rows(statement, values) as Row[]),
          run: (statement, ...values) => telling(() => void rows(statement, values)),
          close: () => telling(() => database.close()),
        };
        return connection;
      }),
  };
}

function number(database: DatabaseSync, pragma: string): number {
  return (database.prepare(`PRAGMA ${pragma}`).get() as Record<string, number>)[pragma] ?? 0;
}

function telling<T>(work: () => T): Promise<T> {
  try {
    return Promise.resolve(work());
  } catch (error) {
    const { errcode } = error as { errcode?: number };
    return Promise.reject(new StorageError(errcode ?? null));
  }
}
