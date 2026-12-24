/** @jest-environment node */
import { statSync } from 'node:fs';

import { createDatabase, flushEveryCommit, unlock } from './database';
import { createDatabaseKeys, KeyStoreSilent } from './key-manager';
import { memoryKeys, nodeRandom, nodeStorage } from './node';
import { failing, PhoneFolder } from './node/phone';
import { IN_MEMORY, StorageError, type Connection } from './ports';

const open = async () => {
  const connection = await nodeStorage('').open(IN_MEMORY);
  await connection.run('CREATE TABLE t (n INTEGER)');
  return { connection, database: createDatabase(connection) };
};
const numbers = async (database: Pick<Connection, 'all'>) =>
  (await database.all<{ n: number }>('SELECT n FROM t ORDER BY rowid')).map(({ n }) => n);

describe('the one writer', () => {
  it('finishes one piece of work before the next, and a read waits its turn', async () => {
    const { database } = await open();
    const add = (n: number) =>
      database.write(async ({ all, run }) => {
        const [row] = await all<{ n: number }>('SELECT count(*) AS n FROM t');
        await run('INSERT INTO t VALUES (?)', n * 100 + (row?.n ?? 0));
      });
    const [, , seen] = await Promise.all([add(1), add(2), numbers(database), add(3)]);
    expect(seen).toEqual([100, 201]);
    expect(await numbers(database)).toEqual([100, 201, 302]);
  });

  it('writes nothing of a piece of work that fails, and goes on with the next', async () => {
    const { database } = await open();
    const failed = database.write(async ({ run }) => {
      await run('INSERT INTO t VALUES (1)');
      throw new Error('stop');
    });
    const after = database.write(({ run }) => run('INSERT INTO t VALUES (2)'));
    await expect(failed).rejects.toThrow('stop');
    await after;
    expect(await numbers(database)).toEqual([2]);
  });

  it('writes nothing when the phone is full at the commit', async () => {
    const phone = new PhoneFolder();
    const connection = await phone.parts().storage.open('t.db');
    await connection.run('CREATE TABLE t (n INTEGER)');
    const database = createDatabase(connection);
    phone.fault = failing(/COMMIT/, 13);
    const failed = database.write(({ run }) => run('INSERT INTO t VALUES (1)'));
    await expect(failed).rejects.toMatchObject({ trouble: 'full', code: 13 });
    expect(await numbers(database)).toEqual([]);
  });
});

describe('a file that is written anew', () => {
  /** Of 40 rows, each on pages of its own, 30 are gone. */
  async function openHollow() {
    const phone = new PhoneFolder();
    const connection = await phone.parts().storage.open('t.db');
    await connection.run('PRAGMA journal_mode = WAL');
    await connection.run('CREATE TABLE t (n INTEGER, bytes BLOB)');
    const database = createDatabase(connection);
    for (let n = 1; n <= 40; n += 1) {
      await database.write(({ run }) => run('INSERT INTO t VALUES (?, zeroblob(9000))', n));
    }
    await database.write(({ run }) => run('DELETE FROM t WHERE n % 4 <> 0'));
    await database.emptyLog();
    const size = () => ['', '-wal'].map((end) => statSync(phone.path(`t.db${end}`)).size);
    return { phone, database, size };
  }
  const left = Array.from({ length: 10 }, (_, at) => (at + 1) * 4);

  it('holds the rows as they stood and nothing else', async () => {
    const { database, size } = await openHollow();
    const [before = 0] = size();
    const during = database.writeAnew();
    // What comes meanwhile waits its turn.
    expect(await numbers(database)).toEqual(left);
    await during;
    const [after = 0, log] = size();
    expect(log).toBe(0);
    expect(after).toBeLessThan(before / 3);
    expect(await numbers(database)).toEqual(left);
  });

  it.each([
    ['is full', 13],
    ['fails', 10],
  ])('is the file as it was where the storage %s, and the work goes on', async (_what, code) => {
    const { phone, database, size } = await openHollow();
    const before = size();
    phone.fault = failing(/VACUUM/, code);
    await database.writeAnew();
    expect(size()).toEqual(before);
    await database.write(({ run }) => run('INSERT INTO t VALUES (41, NULL)'));
    expect(await numbers(database)).toEqual([...left, 41]);
  });
});

it('refuses a phone that does not flush every commit', async () => {
  const lazy: Connection = {
    all: () => Promise.resolve([{ synchronous: 1 }] as never),
    run: () => Promise.resolve(),
    close: () => Promise.resolve(),
  };
  await expect(flushEveryCommit(lazy)).rejects.toThrow(StorageError);
  const { connection } = await open();
  await connection.run('PRAGMA synchronous = OFF');
  await unlock(connection, '00'.repeat(32));
  expect(await connection.all('PRAGMA synchronous')).toEqual([{ synchronous: 2 }]);
});

it('says nothing about a statement, a value or a key in an error', async () => {
  const { connection } = await open();
  const error = await connection.run("INSERT INTO nowhere VALUES ('Synthetika')").catch(String);
  expect(error).toBe('StorageError: storage failed, SQLite code 1');
});

describe('a key', () => {
  it('is 32 bytes from the secure source, and stays', async () => {
    const entries = new Map<string, string>();
    const keys = createDatabaseKeys(memoryKeys(entries), nodeRandom);
    const made = await keys.findOrMake('anna', 1);
    expect(made).toMatch(/^[0-9a-f]{64}$/);
    expect(await keys.findOrMake('anna', 1)).toBe(made);
    expect(await keys.findOrMake('anna', 2)).not.toBe(made);
    expect([...entries.keys()]).toEqual(['dbkey.anna', 'dbkey.anna.2']);
  });

  it('is used only when the key store has kept it', async () => {
    const forgets = { get: () => Promise.resolve(null), set: () => Promise.resolve() };
    const keys = createDatabaseKeys(forgets, nodeRandom);
    await expect(keys.findOrMake('anna', 1)).rejects.toThrow(KeyStoreSilent);
  });
});
