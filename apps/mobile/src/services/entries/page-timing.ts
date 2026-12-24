import { timingOf } from '@/services/collection/timing';

/** What a member opens again and again, and has to stand there within a second (S18). */
export const TIMED_PAGES = ['entries', 'record'] as const;
export type TimedPage = (typeof TIMED_PAGES)[number];

/**
 * How long My entries and the page of a household take: from the tap until what the phone holds of
 * them now was read and is on the screen. A name and milliseconds, in memory only.
 */
export const pageTiming = timingOf(TIMED_PAGES, () => performance.now());
