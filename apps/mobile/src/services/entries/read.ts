import { isUntouched } from '@/services/record-store/draft-erase';
import type { Cursor, ListedRecord, Marks, WaitingRecord } from '@/services/record-store/entries';
import type { RecordStore } from '@/services/record-store/store';
import type { Draft } from '@/services/record-store/types';

import { chipOf, memberWord, type Chip, type Flags, type MemberWord } from './member-word';

/** One household in the member's list: unfinished, or saved. */
export type Entry =
  | { readonly kind: 'draft'; readonly at: string; readonly id: string; readonly draft: Draft }
  | ({ readonly kind: 'saved'; readonly at: string } & MemberWord & ListedRecord);

export interface EntriesPage {
  readonly entries: readonly Entry[];
  /** Where the next page begins. Null behind the last one. */
  readonly next: Cursor | null;
}

/**
 * What the pages, the reminders and the sign-out read of a member's households on this phone. It
 * is the one place where they are counted, so that every page says the same.
 */
export interface EntriesRead {
  /**
   * Those that are not yet at the server. They count also in a file that was set aside: the member
   * saved them, and nothing may call them sent.
   */
  waiting(): Promise<number>;
  /** When the oldest of them was saved. Of those in a file that was set aside nobody knows it. */
  oldestWaitingAt(): Promise<string | null>;
  /** How many stand under each chip. A household stands under one. */
  counts(): Promise<Readonly<Record<Chip, number>>>;
  /** All that the member has saved here. */
  own(): Promise<number>;
  /** The newest first, under one chip or all of them, as many as are asked for. */
  page(chip: Chip | null, after: Cursor | null, most?: number): Promise<EntriesPage>;
  /** Those that wait, the oldest first, as they are sent. */
  waitingRecords(): Promise<readonly WaitingRecord[]>;
  /** When the phone last heard from the server, in the server's own time. */
  lastSyncAt(): Promise<string | null>;
  /** Those of other members on this phone that are not sent yet. A number, and never more. */
  othersWaiting(): number;
}

/** What the phone knows of households that stand in other files than the one in use. */
export interface Beside {
  /** The member's own in files that were set aside (PA-47). */
  readonly keptWaiting: () => number;
  readonly othersWaiting: () => number;
}

/** The part of the record store that is read. */
export type ReadRecords = Pick<
  RecordStore,
  'entries' | 'listDrafts' | 'countWaiting' | 'countByState'
>;

/** More than a screen shows at 200 percent or at any other size, and few enough to be read at once. */
export const PAGE = 50;

export const flagsOf = (marks: Omit<Marks, 'state'>): Flags => ({
  held: marks.isHeld,
  stuck: marks.isStuck,
  change_not_sent: marks.isChangeNotSent,
  server_status: marks.serverStatus,
});

/** The newest first. Of one second the order is that of the IDs, so that it is always the same. */
const isBefore = (one: Cursor, other: Cursor): boolean =>
  one.at === other.at ? one.id > other.id : one.at > other.at;

/**
 * All that a member has saved, wherever each one is on its way. `beside`: those that this file does
 * not hold.
 */
export async function countOwn(
  records: Pick<RecordStore, 'countByState'>,
  beside: number,
): Promise<number> {
  const { saved, received, held, secured, trimmed } = await records.countByState();
  return saved + received + held + secured + trimmed + beside;
}

export function createEntriesRead(records: ReadRecords, beside: Beside): EntriesRead {
  const { entries } = records;

  /**
   * Those that Resume draft lists too. It takes away the forms in which nothing was given. Here
   * they are only left out: this is read also while a form is open over the page, and that one may
   * have nothing in it yet.
   */
  const drafts = async () => (await records.listDrafts()).filter((draft) => !isUntouched(draft));

  async function savedPage(
    chip: Chip | null,
    after: Cursor | null,
    most: number,
  ): Promise<readonly Entry[]> {
    const kinds = (await entries.countByMarks()).filter(
      (marks) => chip === null || chipOf(memberWord(marks.state, flagsOf(marks))) === chip,
    );
    const rows = await entries.list(kinds, after, most + 1);
    return rows.map((row) => ({
      ...{ ...row, ...memberWord(row.state, flagsOf(row)) },
      ...{ kind: 'saved' as const, at: row.firstSavedAt },
    }));
  }
  async function draftPage(after: Cursor | null): Promise<readonly Entry[]> {
    const all = (await drafts()).map((draft) => ({
      ...{ kind: 'draft' as const, id: draft.recordId, at: draft.updatedAt, draft },
    }));
    return all.filter((one) => after === null || isBefore(after, one));
  }

  return {
    waiting: async () => (await records.countWaiting()) + beside.keptWaiting(),
    oldestWaitingAt: () => entries.oldestWaitingAt(),

    async counts() {
      const counts = { draft: 0, on_this_phone: 0, sent: 0, needs_attention: 0 };
      counts.draft = (await drafts()).length;
      for (const { count, ...marks } of await entries.countByMarks()) {
        counts[chipOf(memberWord(marks.state, flagsOf(marks)))] += count;
      }
      return counts;
    },

    own: () => countOwn(records, beside.keptWaiting()),

    async page(chip, after, most = PAGE) {
      const found = [
        ...(chip === null || chip === 'draft' ? await draftPage(after) : []),
        ...(chip === 'draft' ? [] : await savedPage(chip, after, most)),
      ].sort((one, other) => (isBefore(one, other) ? -1 : 1));
      const page = found.slice(0, most);
      const last = page.at(-1);
      const isLast = found.length <= most || last === undefined;
      return { entries: page, next: isLast ? null : { at: last.at, id: last.id } };
    },

    waitingRecords: () => entries.listWaiting(),
    lastSyncAt: () => entries.lastHeardAt(),
    othersWaiting: beside.othersWaiting,
  };
}
