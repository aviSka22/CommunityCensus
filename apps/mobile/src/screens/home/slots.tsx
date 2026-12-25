import type { ReactNode } from 'react';

/**
 * The places on Home that later stages fill. A piece decides by itself when it shows, and draws
 * nothing until then, so Home's page is the same whatever stands in them.
 */
export interface HomeSlots {
  /** Above everything else on the page: the important announcement not opened yet (S26, PA-30). */
  readonly announcement?: ReactNode;
  /** What the member should do now: the reminder of families that wait (S19). */
  readonly banner?: ReactNode;
  /** Under Add household: "Add a helper", or "Add people" for a leader (S24, PA-37). */
  readonly secondButton?: ReactNode;
}

/** One line for each place, written by the stage that fills it. The page is never edited for it. */
export const HOME_SLOTS: HomeSlots = {};
