import { createDatabase, unlock, type Database } from './database';
import { withFile } from './device-index';
import { inTime } from './key-manager';
import {
  countWaiting,
  currentName,
  keptName,
  type MemberFilesParts,
  type OpenMember,
} from './member-files';
import { StorageError } from './ports';
import { closeUntouched, finishClosing, isHollow } from './whole-file';

/** An open file from which households can go. Nothing can be saved in it. */
export type SendableFile = Omit<OpenMember, 'references'>;

/**
 * A file that is open only so that its households can be sent (PA-47): that of a member who is not
 * at work here, or one that was set aside and opens again.
 */
export interface LentFile extends SendableFile {
  /** Its member wants it. It is being closed, so a request for it is of no more use. */
  readonly takenBack: AbortSignal;
  /** Once nothing more goes from it. */
  close(): Promise<void>;
}

interface Lent {
  readonly stop: AbortController;
  /** When the file is closed, or was not opened at all. */
  readonly over: Promise<void>;
  close: () => Promise<void>;
}

/**
 * Two never write in one file, and its member always comes first. So each file of a member who is at
 * work is known here, and of every other member one file at most is lent.
 */
export function createLending({ storage, files, keys, index, steps }: MemberFilesParts) {
  const newest = steps.at(-1)?.to ?? 0;
  /** By name, the files in which a member is at work, and the end of each that is being closed. */
  const atWork = new Map<string, Promise<unknown> | null>();
  const lent = new Map<string, Lent>();
  /** How often the files of each member are being opened for themselves just now. */
  const wanted = new Map<string, number>();
  const want = (memberId: string, more: 1 | -1) =>
    void wanted.set(memberId, (wanted.get(memberId) ?? 0) + more);

  /** Its name, where it opened before and nothing half-done stands beside it. */
  function nameOf(memberId: string, fileNo: number): string | null {
    const file = index.of(memberId).files.find((one) => one.fileNo === fileNo);
    if (file === undefined || file.structure === null || file.saidCorrupt) return null;
    if (file.kept !== null && !file.kept.opensAgain) return null;
    const name = file.kept === null ? currentName(memberId) : keptName(memberId, fileNo);
    // Its member may never come back to put right what a stop has left of its name.
    finishClosing(files, name);
    // A copy is there after a stop in the middle of a change. The member's own next start ends it.
    const isHalfDone = files.names().some((one) => one.startsWith(`${name}.pre-v`));
    return isHalfDone || isHollow(files, name) ? null : name;
  }

  /** Never makes, changes, renames or sets aside anything. Null for any trouble at all. */
  async function open(memberId: string, fileNo: number): Promise<SendableFile | null> {
    const name = nameOf(memberId, fileNo);
    if (name === null) return null;
    await atWork.get(name);
    if (atWork.has(name)) return null;
    const key = await inTime(keys.find(memberId, fileNo));
    if (key === null) return null;
    const before = files.names();
    const connection = await storage.open(name);
    let structure: number;
    try {
      ({ structure } = await unlock(connection, key));
      if (structure === 0 || structure > newest) throw new StorageError(null);
    } catch {
      await closeUntouched(files, connection, name, before);
      return null;
    }

    /** Of a kept file the next start of its member looks at every byte again. */
    const noteCorrupt = () =>
      void index
        .change(memberId, (here) => {
          const kept = here.files.find((one) => one.fileNo === fileNo)?.kept ?? null;
          return withFile(
            here,
            fileNo,
            kept === null ? { saidCorrupt: true } : { kept: { ...kept, opensAgain: false } },
          );
        })
        .catch(() => undefined);
    const database = createDatabase(connection, noteCorrupt);
    return {
      database,
      structure,
      async noteWaiting() {
        const waiting = await countWaiting(database);
        await index.change(memberId, (here) => withFile(here, fileNo, { waiting }));
      },
    };
  }

  return {
    async openToSend(memberId: string, fileNo: number): Promise<LentFile | null> {
      if ((wanted.get(memberId) ?? 0) > 0 || lent.has(memberId)) return null;
      let end = (): void => undefined;
      const stop = new AbortController();
      const over = new Promise<void>((resolve) => (end = resolve));
      const one: Lent = { stop, over, close: () => Promise.resolve() };
      lent.set(memberId, one);
      const giveBack = () => {
        lent.delete(memberId);
        end();
      };
      const file = await open(memberId, fileNo).catch(() => null);
      let closing: Promise<void> | null = null;
      one.close = () =>
        (closing ??= (file?.database.close() ?? Promise.resolve()).finally(giveBack));
      if (file !== null && !stop.signal.aborted) {
        return { ...file, takenBack: stop.signal, close: one.close };
      }
      await one.close().catch(() => undefined);
      return null;
    },

    /** The member wants their files. Gives what says that they have them. */
    async takeBack(memberId: string): Promise<() => void> {
      want(memberId, 1);
      const one = lent.get(memberId);
      one?.stop.abort();
      await one?.close().catch(() => undefined);
      await one?.over;
      await atWork.get(currentName(memberId));
      return () => want(memberId, -1);
    },

    /** The member is at work in this file from here on, until it is closed. */
    atWorkIn(name: string, database: Database): Database {
      atWork.set(name, null);
      return {
        ...database,
        async close() {
          const closed = database.close();
          const isOver = closed.catch(() => undefined);
          atWork.set(name, isOver);
          // Where it fails, the file may still be open here. Then it is never lent.
          await closed;
          if (atWork.get(name) === isOver) atWork.delete(name);
        },
      };
    },
  };
}
