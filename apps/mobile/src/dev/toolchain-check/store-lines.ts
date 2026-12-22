import type { RecordStore } from '@/services/record-store/store';
import { MARKS, median, type Mark } from '@/services/collection/timing';

/** What the phone holds for the member who is signed in: numbers and the names of steps only. */
export interface Held {
  readonly records: number;
  /** Of the revisions, those whose bytes still have the hash they were saved with. */
  readonly verified: number;
  /** The step at which each unfinished form stands. */
  readonly drafts: readonly string[];
}

export async function readHeld(
  records: Pick<RecordStore, 'listRecords' | 'listDrafts' | 'verifyAllHashes'>,
): Promise<Held> {
  const { looked, wrong } = await records.verifyAllHashes();
  return {
    records: (await records.listRecords()).length,
    verified: looked - wrong.length,
    drafts: (await records.listDrafts()).map(({ step }) => step),
  };
}

const stepsOf = ({ drafts }: Held) => drafts.join(', ') || 'none';

export const heldLines = (held: Held) =>
  [
    ['store-records', `Records: ${held.records} held, ${held.verified} verified`],
    ['store-drafts', `Drafts: ${stepsOf(held)}`],
  ] as const;

/** For the phone's log, where the emulator jobs read it. */
export const heldForLog = (held: Held) =>
  `store ${held.records} ${held.verified} ${held.drafts.join(',') || 'none'}`;

export type Taken = Readonly<Record<Mark, readonly number[]>>;

/** The median of what was taken since the app started. A trend: a real phone decides. */
export const timingLines = (taken: Taken) =>
  MARKS.map(
    (mark) =>
      [
        `timing-${mark}`,
        `${mark}: ${median(taken[mark]) ?? '-'} ms, median of ${taken[mark].length}`,
      ] as const,
  );

export const timingForLog = (taken: Taken) =>
  MARKS.map((mark) => `timing ${mark} ${taken[mark].length} ${median(taken[mark]) ?? '-'}`);
