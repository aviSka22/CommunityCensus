import { openDatabaseAsync } from 'expo-sqlite';

import { IN_MEMORY, StorageError, type Connection, type Storage } from '../ports';

import { folder } from './folder';

/** `expo-sqlite` has no code on its errors, only this in the words, the same on both systems. */
const CODE = /Error code (\d+)/;

async function telling<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    const said = CODE.exec(error instanceof Error ? error.message : '')?.[1];
    throw new StorageError(said === undefined ? null : Number(said));
  }
}

export const expoStorage: Storage = {
  async open(name) {
    // A connection of its own: the library hands out an open one again under the same name, and
    // after a file is set aside that would be the old file.
    const options = { useNewConnection: true };
    const database = await telling(
      name === IN_MEMORY
        ? openDatabaseAsync(name, options)
        : openDatabaseAsync(name, options, folder().uri),
    );
    const connection: Connection = {
      all: (statement, ...values) => telling(database.getAllAsync(statement, values)),
      run: async (statement, ...values) =>
        void (await telling(database.runAsync(statement, values))),
      close: () => telling(database.closeAsync()),
    };
    return connection;
  },
};
