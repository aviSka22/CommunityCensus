import { createDatabase, NoCipher, type Database } from './database';
import { withFile, withIndex, type DeviceIndex, type KeptBecause } from './device-index';
import { KeyStoreSilent, type DatabaseKeys } from './key-manager';
import { createLending, type LentFile } from './lending';
import { openFile, type RunnerParts } from './migrations/runner';
import { isUnreadable, type Connection } from './ports';
import { verifyHashes } from './verify-hashes';
import { closeUntouched, finishClosing, finishPutBack, isHollow, renameWhole } from './whole-file';

/** The file that a member collects in. There is one at a time, whatever its number. */
export const currentName = (memberId: string) => `member-${memberId}.db`;
export const keptName = (memberId: string, fileNo: number) =>
  `member-${memberId}.set-aside-${fileNo}.db`;

export interface MemberFilesParts extends RunnerParts {
  readonly keys: DatabaseKeys;
  readonly index: DeviceIndex;
}

/** What the phone keeps, outside a member's file, of the numbers in their references. */
export interface ReservedReferences {
  /** A new file's numbers begin above this one. */
  readonly usedTo: number;
  reservedTo(): number | null;
  /** On the storage when it returns. */
  reserveTo(count: number): Promise<void>;
}

export interface OpenMember {
  readonly database: Database;
  readonly structure: number;
  readonly references: ReservedReferences;
  /** Counts the records without a receipt, and writes the count where it is read without a key. */
  noteWaiting(): Promise<void>;
}

/**
 * `no_answer`: the key store is silent, or the storage failed for a reason that passes, such as a
 * full phone. Nothing was changed. `newer`: the file was written by a newer app.
 */
export type OpenedMember = OpenMember | 'no_answer' | 'newer';

export interface MemberFiles {
  /**
   * The file that the member collects in. `isSeen`: somebody has the app before them. A start in the
   * background asks nobody to restart the phone, and sets no file aside.
   */
  open(memberId: string, isSeen?: boolean): Promise<OpenedMember>;
  /** One of the other files, only to send from it. Null where that cannot be, for any reason. */
  openToSend(memberId: string, fileNo: number): Promise<LentFile | null>;
}

/** More households than one file of one collector will hold. */
const REFERENCES_OF_A_FILE = 10_000;

const isBecause = (opened: OpenedMember | KeptBecause): opened is KeptBecause =>
  opened === 'key_absent' || opened === 'file_unreadable';

export function createMemberFiles(given: MemberFilesParts): MemberFiles {
  const parts = { ...given, files: withIndex(given.files) };
  const { files, keys, index, sha256 } = parts;
  const lending = createLending(parts);
  /** Asked to restart by this run of the app. Only a later run may act on it. */
  const askedNow = new Set<string>();

  const has = (name: string) => files.names().includes(name);
  const lastKept = (memberId: string) =>
    index.of(memberId).files.findLast((file) => file.kept !== null)?.fileNo ?? 0;
  const currentNumber = (memberId: string) => lastKept(memberId) + 1;

  /** Brings what a stop left half-way to its end, before anything is opened. */
  async function settle(memberId: string): Promise<void> {
    const start = `member-${memberId}.set-aside-`;
    const inFolder = files.names().filter((name) => name.startsWith(start));
    for (const fileNo of new Set(
      inFolder.map((name) => Number.parseInt(name.slice(start.length))),
    )) {
      finishClosing(files, keptName(memberId, fileNo));
      if (index.of(memberId).files.some((file) => file.fileNo === fileNo)) continue;
      // The index was lost. Why the file was kept is not known any more.
      await index.change(memberId, (here) =>
        withFile(here, fileNo, {
          kept: { because: 'file_unreadable', memberKnows: true, opensAgain: false },
        }),
      );
    }
    finishClosing(files, currentName(memberId));
    const last = lastKept(memberId);
    const known = index.of(memberId).files;
    // A later file was opened only after the renames of the one before were finished.
    const hasLater = known.some((file) => file.fileNo > last);
    if (last > 0 && !hasLater && !has(keptName(memberId, last))) {
      renameWhole(files, currentName(memberId), keptName(memberId, last));
    }
    // After the renames: until they are finished, a copy can stand under the name of another file.
    for (const { fileNo } of known) finishPutBack(files, keptName(memberId, fileNo));
    finishPutBack(files, currentName(memberId));
  }

  /** Tries every kept file with the keys that the phone holds. One that opens stays where it is. */
  async function tryKept(memberId: string): Promise<void> {
    for (const { fileNo, kept } of index.of(memberId).files) {
      const name = keptName(memberId, fileNo);
      if (kept === null || kept.opensAgain || isHollow(files, name)) continue;
      const key = await keys.find(memberId, fileNo).catch(() => null);
      if (key === null) continue;
      const before = files.names();
      const file = await openFile(parts, name, key, false).catch(() => null);
      if (file === null || file === 'newer') continue;
      let waiting: number;
      try {
        // Reads every byte that was saved, so a file that is damaged further in stays closed.
        await verifyHashes(file.connection, sha256);
        waiting = await countWaiting(file.connection);
      } catch {
        await closeUntouched(files, file.connection, name, before);
        continue;
      }
      await file.connection.close();
      const { structure } = file;
      await index.change(memberId, (here) =>
        withFile(here, fileNo, { structure, waiting, kept: { ...kept, opensAgain: true } }),
      );
    }
  }

  /** The key of the current file, or null where it is gone. A silent key store throws. */
  async function findKey(
    memberId: string,
    isThere: boolean,
    isSeen: boolean,
  ): Promise<string | null> {
    const fileNo = currentNumber(memberId);
    if (!isThere) return keys.findOrMake(memberId, fileNo);
    try {
      return await keys.find(memberId, fileNo);
    } catch (error) {
      // Still silent after a restart was asked for: the member is not kept waiting any longer.
      if (isSeen && index.of(memberId).restartAsked && !askedNow.has(memberId)) return null;
      throw error;
    }
  }

  async function openCurrent(
    memberId: string,
    isSeen: boolean,
  ): Promise<OpenedMember | KeptBecause> {
    const name = currentName(memberId);
    const fileNo = currentNumber(memberId);
    const known = index.of(memberId).files.find((file) => file.fileNo === fileNo);
    const wasUsed = known !== undefined && known.structure !== null;
    const before = files.names();
    const hasSides = before.some((one) => one.startsWith(name) && one !== name);

    const key = await findKey(memberId, before.includes(name) || hasSides, isSeen);
    if (key === null) return 'key_absent';
    if (known?.saidCorrupt === true) return 'file_unreadable';
    if (isHollow(files, name) && (wasUsed || hasSides)) return 'file_unreadable';

    let connection: Connection | null = null;
    try {
      const file = await openFile(parts, name, key, !wasUsed);
      if (file === 'newer') return 'newer';
      connection = file.connection;
      const waiting = await countWaiting(connection);
      const { structure } = file;
      await index.change(memberId, (here) => ({
        ...withFile(here, fileNo, { structure, waiting }),
        restartAsked: false,
      }));
      const noteCorrupt = () =>
        void index
          .change(memberId, (here) => withFile(here, fileNo, { saidCorrupt: true }))
          .catch(() => undefined);
      const database = lending.atWorkIn(name, createDatabase(connection, noteCorrupt));
      const reservedTo = () => index.of(memberId).refReservedTo;
      return {
        database,
        structure,
        references: {
          usedTo: reservedTo() ?? (fileNo - 1) * REFERENCES_OF_A_FILE,
          reservedTo,
          reserveTo: (count) =>
            index.change(memberId, (here) => ({ ...here, refReservedTo: count })),
        },
        async noteWaiting() {
          const now = await countWaiting(database);
          await index.change(memberId, (here) => withFile(here, fileNo, { waiting: now }));
        },
      };
    } catch (error) {
      if (connection !== null) await closeUntouched(files, connection, name, before);
      if (isUnreadable(error) && before.includes(name)) return 'file_unreadable';
      throw error;
    }
  }

  /**
   * Sets a file aside, untouched, so that collection carries on in a fresh one (PA-47). The same
   * for a missing key and a damaged file. The fresh file's key comes first: without it the member
   * could not go on, and then nothing is renamed.
   */
  async function onUnopenableFile(memberId: string, because: KeptBecause): Promise<void> {
    const fileNo = currentNumber(memberId);
    await keys.findOrMake(memberId, fileNo + 1);
    await index.change(memberId, (here) => ({
      ...withFile(here, fileNo, {
        saidCorrupt: false,
        kept: { because, memberKnows: false, opensAgain: false },
      }),
      restartAsked: false,
    }));
    renameWhole(files, currentName(memberId), keptName(memberId, fileNo));
  }

  return {
    openToSend: lending.openToSend,

    async open(memberId, isSeen = true) {
      const hasThem = await lending.takeBack(memberId);
      try {
        await settle(memberId);
        await tryKept(memberId);
        let opened = await openCurrent(memberId, isSeen);
        if (isBecause(opened) && isSeen) {
          await onUnopenableFile(memberId, opened);
          opened = await openCurrent(memberId, isSeen);
        }
        return isBecause(opened) ? 'no_answer' : opened;
      } catch (error) {
        if (error instanceof NoCipher) throw error;
        if (error instanceof KeyStoreSilent && isSeen) {
          askedNow.add(memberId);
          await index
            .change(memberId, (here) => ({ ...here, restartAsked: true }))
            .catch(() => undefined);
        }
        return 'no_answer';
      } finally {
        hasThem();
      }
    },
  };
}

/** What it means that a household waits: it is saved, and no receipt for it is here. */
export const WAITS = "record.state = 'saved'";

/** The one way to count them. */
export async function countWaiting(file: Pick<Connection, 'all'>): Promise<number> {
  const [row] = await file.all<{ waiting: number }>(
    `SELECT count(*) AS waiting FROM record WHERE ${WAITS}`,
  );
  return row?.waiting ?? 0;
}
