import { inTransaction, readStructure, type Transaction } from '@/storage/database';
import {
  isUnreadable,
  StorageError,
  type CarriedFile,
  type Connection,
  type FileSystem,
  type Storage,
} from '@/storage/ports';
import { isHollow, lacksRoomForChange, removeWhole, renameWhole } from '@/storage/whole-file';

/** The tables that this build reads: `PRAGMA user_version` of the file (data dictionary). */
export const FORMAT = 1;

/** What is searched and changed. It stands beside the members' files and holds nothing of them. */
const NAME = 'places.db';
const NEW = 'places.new.db';
/** An empty file. Its name tells with which list of the app the copy was compared last. */
const COMPARED = 'places.compared-';

/** SQLite's "malformed", and its "full". */
const CORRUPT = 11;
const FULL = 13;

export interface PlacesFileParts {
  readonly storage: Storage;
  readonly files: FileSystem;
  /** The list that comes with this app. */
  readonly carried: CarriedFile;
}

/** Which list a file holds, and how new it is. */
export interface ListHeld {
  readonly listId: string;
  readonly version: number;
}

/** The app's own list takes its place. */
class OfNoUse extends Error {}

export async function listIn(from: Pick<Transaction, 'all'>): Promise<ListHeld> {
  const [list] = await from.all<ListHeld>('SELECT list_id AS listId, version FROM place_meta');
  if (list === undefined) throw new StorageError(CORRUPT);
  return list;
}

async function look(connection: Connection): Promise<ListHeld> {
  if ((await readStructure(connection)) !== FORMAT) throw new OfNoUse();
  return listIn(connection);
}

/**
 * The log goes into the file, or it would stay as large as the largest change was, and keep the
 * room of the phone from the households. Also after a change that did not work: SQLite had written
 * a part of that. False where the phone has no room for the file to grow.
 */
function emptyLog(connection: Connection): Promise<boolean> {
  return connection.run('PRAGMA wal_checkpoint(TRUNCATE)').then(
    () => true,
    (error: unknown) => !(error instanceof StorageError && error.trouble === 'full'),
  );
}

/**
 * Null where nothing can be read from it, now or later. Fails where that may pass. A copy that is
 * of no use goes at once: the phone may have no room for the app's list beside it.
 */
async function openCopy({ storage, files }: PlacesFileParts) {
  if (isHollow(files, NAME)) return null;
  const connection = await storage.open(NAME);
  try {
    // Such a log holds the room that it would need, and nothing could be saved until it is gone.
    if (!(await emptyLog(connection))) throw new OfNoUse();
    return { connection, ...(await look(connection)) };
  } catch (error) {
    await connection.close().catch(() => undefined);
    if (!(isUnreadable(error) || error instanceof OfNoUse)) throw error;
    removeWhole(files, NAME);
    return null;
  }
}

/** The app's own list, whole, beside the copy that is in use. */
async function bring({ storage, files, carried }: PlacesFileParts): Promise<ListHeld> {
  removeWhole(files, NEW);
  await carried.copyTo(NEW);
  const connection = await storage.open(NEW);
  try {
    const list = await look(connection);
    const [said] = await connection.all<{ quick_check: string }>('PRAGMA quick_check(1)');
    if (said?.quick_check !== 'ok') throw new StorageError(CORRUPT);
    // The file keeps this. Whoever searches then never waits for what is written meanwhile.
    await connection.run('PRAGMA journal_mode = WAL');
    return list;
  } finally {
    await connection.close();
  }
}

/**
 * Opens the copy that is searched. The app's own list takes its place where there is none, where
 * it cannot be read, and where the app has come with another list or with a later version of the
 * same one. An app with an earlier version changes nothing: what was fetched since then stays.
 *
 * Nothing is lost with a copy. The next question to the server brings what the app's list lacks.
 */
export async function openCopyToSearch(
  parts: PlacesFileParts,
  isDamaged = false,
): Promise<Connection> {
  const { files, carried } = parts;
  files.prepare();
  const mark = COMPARED + carried.mark;
  if (isDamaged) removeWhole(files, NAME);
  let copy = await openCopy(parts);
  if (copy === null || !files.names().includes(mark)) {
    try {
      const own = await bring(parts);
      if (copy?.listId === own.listId && copy.version >= own.version) {
        removeWhole(files, NEW);
      } else {
        const earlier = copy;
        copy = null;
        await earlier?.connection.close();
        removeWhole(files, NAME);
        renameWhole(files, NEW, NAME);
      }
      for (const name of files.names()) if (name.startsWith(COMPARED)) files.remove(name);
      files.create(mark);
    } catch (error) {
      try {
        // Megabytes that are of no use, on a phone that may have had no room for them.
        removeWhole(files, NEW);
      } catch {
        // The next try begins with this.
      }
      // Where there is no room for the app's list, the one that is here goes on.
      if (copy === null) throw error;
    }
    copy ??= await openCopy(parts);
    if (copy === null) throw new StorageError(CORRUPT);
  }
  await copy.connection.run('PRAGMA query_only = ON');
  return copy.connection;
}

/** Without it an update could take the last room of the phone, and no household could be saved. */
export function mustHaveRoom({ files }: PlacesFileParts): void {
  if (lacksRoomForChange(files, NAME)) throw new StorageError(FULL);
}

/** All of the work or nothing of it, on a connection of its own beside the one that searches. */
export async function changeCopy(
  { storage }: PlacesFileParts,
  work: (transaction: Transaction) => Promise<void>,
): Promise<void> {
  const connection = await storage.open(NAME);
  try {
    await inTransaction(connection, work);
  } finally {
    await emptyLog(connection);
    await connection.close();
  }
}
