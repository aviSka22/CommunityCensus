import type { Connection, FileSystem } from './ports';

/** What SQLite keeps beside a database. */
const SIDE_FILES = ['-journal', '-wal', '-shm'];
/** The database's own name for as long as it is being closed. */
const CLOSING = '.closing';

const has = (files: FileSystem, name: string) => files.names().includes(name);

/**
 * Renames a database with everything that stands beside it under its name, the database last: a
 * stop in between cannot leave an old write-ahead log beside a fresh file (PA-51). Doing it again
 * finishes it.
 */
export function renameWhole(files: FileSystem, from: string, to: string): void {
  for (const name of files.names()) {
    if (name.startsWith(from) && name !== from) files.rename(name, to + name.slice(from.length));
  }
  // A log without its database: an empty file stands for what is gone.
  if (!has(files, from)) files.create(from);
  files.rename(from, to);
}

/**
 * Closes a database that did not open, and leaves its bytes as they are. SQLite writes the log
 * into the file when the last connection closes, whether or not it could read it, unless the file
 * is no longer where it was opened. `before` is what the folder held before the attempt.
 */
export async function closeUntouched(
  files: FileSystem,
  connection: Connection,
  name: string,
  before: readonly string[],
): Promise<void> {
  if (!before.includes(name)) return connection.close();
  files.rename(name, name + CLOSING);
  try {
    await connection.close();
  } finally {
    files.rename(name + CLOSING, name);
  }
  for (const side of SIDE_FILES) {
    const made = name + side;
    if (has(files, made) && !before.includes(made)) files.remove(made);
  }
}

/** Puts right what a stop inside `closeUntouched` left. */
export function finishClosing(files: FileSystem, name: string): void {
  if (has(files, name + CLOSING)) files.rename(name + CLOSING, name);
}

/** Nothing can be read from it, and opening it would make SQLite remove the log beside it. */
export function isHollow(files: FileSystem, name: string): boolean {
  return !has(files, name) || files.size(name) === 0;
}

/** Only for a database whose every byte stands in a copy. */
export function removeWhole(files: FileSystem, name: string): void {
  if (has(files, name)) files.remove(name);
  for (const side of SIDE_FILES) if (has(files, name + side)) files.remove(name + side);
}
