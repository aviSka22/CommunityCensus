import { inTransaction, unlock } from '../database';
import {
  StorageError,
  type Connection,
  type FileSystem,
  type Sha256,
  type Storage,
} from '../ports';
import { verifyHashes } from '../verify-hashes';
import { closeUntouched, finishClosing, removeWhole } from '../whole-file';

/** Tables and columns are added and nothing else, so that the app before can still read it. */
export interface Step {
  readonly to: number;
  readonly statements: readonly string[];
}

export interface RunnerParts {
  readonly storage: Storage;
  readonly files: FileSystem;
  readonly sha256: Sha256;
  readonly steps: readonly Step[];
}

const NOT_A_DATABASE = 26;

export interface OpenFile {
  readonly connection: Connection;
  /** Below the newest step when a change of the structure did not work. The file is as before. */
  readonly structure: number;
}

const SPARE_BYTES = 10 * 1024 * 1024;

/** Every byte of the file from before the change. Its name says that it is whole. */
const copyOf = (name: string, to: number) => `${name}.pre-v${to}`;
const PART = '.part';

class Newer extends Error {}

/**
 * Opens a member's file and brings its structure up to this build's: copy, change, verify every
 * hash, and only then let the copy go. A file with a newer structure is not written to. When this
 * fails nothing is left open, and the file's bytes are as they were. `mayBeNew` is false for a
 * file that held a structure before: one that has none now lost what was in it.
 */
export async function openFile(
  parts: RunnerParts,
  name: string,
  key: string,
  mayBeNew: boolean,
): Promise<OpenFile | 'newer'> {
  const { storage, files, sha256, steps } = parts;
  const newest = steps.at(-1)?.to ?? 0;
  const has = (one: string) => files.names().includes(one);

  /** Opens it for `work`, and closes it untouched when that fails. */
  async function open<T>(work: (file: OpenFile) => Promise<T>): Promise<T> {
    const before = files.names();
    const connection = await storage.open(name);
    try {
      return await work({ connection, ...(await unlock(connection, key)) });
    } catch (error) {
      await closeUntouched(files, connection, name, before);
      throw error;
    }
  }

  /** The copy is whole, and nothing was saved since it was made. */
  function putBack(copy: string): void {
    removeWhole(files, name);
    files.rename(copy, name);
  }

  /** A stop in the middle of a change leaves a part of a copy, or a whole copy. */
  function copyLeft(): string | undefined {
    finishClosing(files, name);
    for (const { to } of steps) {
      if (has(copyOf(name, to) + PART)) files.remove(copyOf(name, to) + PART);
    }
    const left = steps.map(({ to }) => copyOf(name, to)).find(has);
    if (left === undefined || has(name)) return left;
    putBack(left);
    return undefined;
  }

  async function apply({ connection }: OpenFile, step: Step): Promise<OpenFile> {
    await inTransaction(connection, async (transaction) => {
      for (const statement of step.statements) await transaction.run(statement);
      await transaction.run(`PRAGMA user_version = ${step.to}`);
    });
    return { connection, structure: step.to };
  }

  async function verified(file: OpenFile): Promise<OpenFile> {
    const { wrong } = await verifyHashes(file.connection, sha256);
    if (wrong.length > 0) throw new Error(`${wrong.length} records are not what was saved.`);
    return file;
  }

  /** False when the phone has no room for it, or it is not the same. */
  async function copyWhole(copy: string): Promise<boolean> {
    if (files.freeBytes() < 2 * files.size(name) + SPARE_BYTES) return false;
    try {
      await files.copy(name, copy + PART);
      if (files.checksum(copy + PART) !== files.checksum(name)) return false;
      files.rename(copy + PART, copy);
      return true;
    } catch {
      return false;
    } finally {
      if (has(copy + PART)) files.remove(copy + PART);
    }
  }

  /** The file is closed before and after this. False when it is as it was. */
  async function change(step: Step): Promise<boolean> {
    const copy = copyOf(name, step.to);
    if (!(await copyWhole(copy))) return false;
    try {
      await open(async (file) => {
        await closeWhole(await verified(await apply(file, step)));
      });
    } catch {
      putBack(copy);
      return false;
    }
    files.remove(copy);
    return true;
  }

  /** The log goes into the file, so that the file alone is everything. */
  async function closeWhole({ connection }: OpenFile): Promise<void> {
    await connection.run('PRAGMA wal_checkpoint(TRUNCATE)');
    await connection.close();
  }

  /** Whether an earlier change came to its end, looked at again: its copy was never let go. */
  async function settle(copy: string): Promise<void> {
    try {
      await open(async (file) => closeWhole(await verified(file)));
      files.remove(copy);
    } catch {
      putBack(copy);
    }
  }

  const left = copyLeft();
  if (left !== undefined) await settle(left);

  let structure = 0;
  let file: OpenFile | null;
  try {
    file = await open(async (opened) => {
      if (opened.structure > newest) throw new Newer();
      if (opened.structure === 0 && !mayBeNew) throw new StorageError(NOT_A_DATABASE);
      await opened.connection.run('PRAGMA journal_mode = WAL');
      let now = opened;
      // Nothing is in a new file yet, so it needs no copy.
      if (now.structure === 0) for (const step of steps) now = await apply(now, step);
      structure = now.structure;
      if (structure === newest) return now;
      await closeWhole(now);
      return null;
    });
  } catch (error) {
    if (error instanceof Newer) return 'newer';
    throw error;
  }
  if (file !== null) return file;
  for (const step of steps) if (step.to > structure && !(await change(step))) break;
  return open((opened) => Promise.resolve(opened));
}
