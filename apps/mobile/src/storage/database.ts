import {
  IN_MEMORY,
  isUnreadable,
  StorageError,
  type Connection,
  type Storage,
  type Value,
} from './ports';

/** The build carries no cipher, so the key would silently do nothing (master plan Part 8). */
export class NoCipher extends Error {
  constructor() {
    super('The database has no cipher.');
    this.name = 'NoCipher';
  }
}

async function cipherOf(connection: Connection): Promise<string> {
  const [row] = await connection.all<{ cipher_version?: string }>('PRAGMA cipher_version');
  const version = row?.cipher_version?.trim() ?? '';
  if (version === '') throw new NoCipher();
  return version;
}

/** Asked at every start, before there is a member. Fails with `NoCipher`. */
export async function readCipherVersion(storage: Storage): Promise<string> {
  const connection = await storage.open(IN_MEMORY);
  try {
    return await cipherOf(connection);
  } finally {
    await connection.close();
  }
}

const FULL = 2;

/** Every commit is on the storage itself before it returns, on an iPhone too. */
export async function flushEveryCommit(connection: Connection): Promise<void> {
  await connection.run('PRAGMA synchronous = FULL');
  await connection.run('PRAGMA fullfsync = ON');
  const [row] = await connection.all<{ synchronous: number }>('PRAGMA synchronous');
  if (row?.synchronous !== FULL) throw new StorageError(null);
}

export async function readStructure(connection: Connection): Promise<number> {
  const [row] = await connection.all<{ user_version: number }>('PRAGMA user_version');
  if (row === undefined) throw new StorageError(null);
  return row.user_version;
}

/** The first read is what shows whether the key opens the file. */
export async function unlock(connection: Connection, key: string): Promise<{ structure: number }> {
  await connection.run(`PRAGMA key = "x'${key}'"`);
  await cipherOf(connection);
  await flushEveryCommit(connection);
  // What is erased is overwritten with zeros. Every connection has to be told by itself.
  await connection.run('PRAGMA secure_delete = ON');
  return { structure: await readStructure(connection) };
}

export type Transaction = Pick<Connection, 'all' | 'run'>;

/** Everything the work writes, or nothing of it. */
export async function inTransaction<T>(
  connection: Connection,
  work: (transaction: Transaction) => Promise<T>,
): Promise<T> {
  await connection.run('BEGIN EXCLUSIVE');
  try {
    const result = await work(connection);
    await connection.run('COMMIT');
    return result;
  } catch (error) {
    // SQLite may have rolled back by itself, and then there is nothing to roll back.
    await connection.run('ROLLBACK').catch(() => undefined);
    throw error;
  }
}

export interface Database {
  all<Row extends object>(statement: string, ...values: Value[]): Promise<Row[]>;
  /** One transaction. What it wrote is on the storage when this returns. */
  write<T>(work: (transaction: Transaction) => Promise<T>): Promise<T>;
  /**
   * After something was erased: until the log beside the file is emptied, the words still stand in
   * it. Nothing is lost when that does not work, so it does not fail, and the next one does it.
   */
  emptyLog(): Promise<void>;
  close(): Promise<void>;
}

/**
 * One connection, used by one piece of work at a time. The library's own exclusive transactions
 * open a second connection, which does not have the key (ADR-0024), so this one begins its own.
 */
export function createDatabase(
  connection: Connection,
  onUnreadable: () => void = () => undefined,
): Database {
  let last: Promise<unknown> = Promise.resolve();

  function inTurn<T>(work: () => Promise<T>): Promise<T> {
    const turn = last.then(work);
    last = turn.catch((error: unknown) => {
      if (isUnreadable(error)) onUnreadable();
    });
    return turn;
  }

  return {
    all: (statement, ...values) => inTurn(() => connection.all(statement, ...values)),
    write: (work) => inTurn(() => inTransaction(connection, work)),
    emptyLog: () =>
      inTurn(() => connection.run('PRAGMA wal_checkpoint(TRUNCATE)')).catch(() => undefined),
    close: () => inTurn(() => connection.close()),
  };
}
