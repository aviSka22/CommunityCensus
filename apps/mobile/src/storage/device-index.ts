import { createDatabase, flushEveryCommit, type Database } from './database';
import { isUnreadable, StorageError, type FileSystem, type Storage } from './ports';
import { renameWhole } from './whole-file';

export type KeptBecause = 'key_absent' | 'file_unreadable';

/** One database file of a member. */
export interface MemberFile {
  readonly fileNo: number;
  /** The file's structure version, as last seen. Null when it was never seen. */
  readonly structure: number | null;
  /** Saved records without a receipt. As last known, once the file is kept aside. */
  readonly waiting: number;
  /** SQLite called it corrupt while it was in use. Acted on at the next start. */
  readonly saidCorrupt: boolean;
  /** Set when the file is kept aside. It is also what the check-in reports (S17). */
  readonly kept: null | {
    readonly because: KeptBecause;
    readonly memberKnows: boolean;
    /** It opened again, and every hash in it was looked at. */
    readonly opensAgain: boolean;
    /** What tells the server of it, made for the first report after it was set aside (S17). */
    readonly event?: {
      readonly id: string;
      /** The server has said that it has it. */
      readonly isTold: boolean;
    };
  };
}

/** What the phone knows of a member without opening their database. */
export interface MemberHere {
  readonly files: readonly MemberFile[];
  /** No reference above this was given out by any file. Null when it is not known (PA-47). */
  readonly refReservedTo: number | null;
  /** The key store did not answer, and the member was asked to restart the phone. */
  readonly restartAsked: boolean;
  /**
   * How the server knows the files of this member: all under one ID, and by the number of the last
   * report, for one with a lower number replaces nothing. So a fresh file goes on where the one
   * that was set aside has stopped (S17, PA-47).
   */
  readonly report?: { readonly fileId: string; readonly counter: number };
  /** They have signed in while their file did not open. It hears of it once it does. */
  readonly hasSignedIn?: boolean;
}

export interface DeviceIndex {
  of(memberId: string): MemberHere;
  /** Every member who has a file on this phone, by ID. */
  all(): ReadonlyMap<string, MemberHere>;
  /** On the storage when it returns. */
  change(memberId: string, change: (now: MemberHere) => MemberHere): Promise<void>;
  close(): Promise<void>;
}

export const NOTHING_KNOWN: MemberHere = { files: [], refReservedTo: null, restartAsked: false };
const NAME = 'device-index.db';

/**
 * The folder as it is once the index is open. A list without the index is no list: Android's library
 * says that there is nothing when it could not read the folder, and every file would pass for lost.
 */
export function withIndex(files: FileSystem): FileSystem {
  return {
    ...files,
    names() {
      const names = files.names();
      if (!names.includes(NAME)) throw new StorageError(null);
      return names;
    },
  };
}

/**
 * A small file beside the members' databases: member IDs, file numbers and counts, never a name.
 * It is a database only so that a change is whole and flushed, which a plain file cannot promise.
 */
export async function openDeviceIndex(storage: Storage, files: FileSystem): Promise<DeviceIndex> {
  const members = new Map<string, MemberHere>();

  async function open(): Promise<Database> {
    const connection = await storage.open(NAME);
    try {
      await flushEveryCommit(connection);
      await connection.run(
        'CREATE TABLE IF NOT EXISTS member (id TEXT PRIMARY KEY, here TEXT NOT NULL)',
      );
      const rows = await connection.all<{ id: string; here: string }>(
        'SELECT id, here FROM member',
      );
      for (const { id, here } of rows) members.set(id, JSON.parse(here) as MemberHere);
      return createDatabase(connection);
    } catch (error) {
      await connection.close();
      throw error;
    }
  }

  async function openAnew(error: unknown): Promise<Database> {
    if (!isUnreadable(error)) throw error;
    // The folder still tells which files there are. This one is kept too, under another name.
    let number = 1;
    while (files.names().includes(`device-index.set-aside-${number}.db`)) number += 1;
    renameWhole(files, NAME, `device-index.set-aside-${number}.db`);
    return open();
  }

  const database = await open().catch(openAnew);

  return {
    of: (memberId) => members.get(memberId) ?? NOTHING_KNOWN,
    all: () => new Map(members),
    async change(memberId, change) {
      const here = await database.write(async (transaction) => {
        const before = members.get(memberId) ?? NOTHING_KNOWN;
        const after = change(before);
        const text = JSON.stringify(after);
        if (text === JSON.stringify(before)) return before;
        await transaction.run(
          'INSERT INTO member (id, here) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET here = excluded.here',
          memberId,
          text,
        );
        return after;
      });
      members.set(memberId, here);
    },
    close: () => database.close(),
  };
}

/** The same member with one of the files changed, or added. */
export function withFile(
  here: MemberHere,
  fileNo: number,
  change: Partial<Omit<MemberFile, 'fileNo'>>,
): MemberHere {
  const known = here.files.find((file) => file.fileNo === fileNo) ?? {
    fileNo,
    structure: null,
    waiting: 0,
    saidCorrupt: false,
    kept: null,
  };
  const others = here.files.filter((file) => file.fileNo !== fileNo);
  const files = [...others, { ...known, ...change }].sort((one, two) => one.fileNo - two.fileNo);
  return { ...here, files };
}
