/**
 * How long three things take a member (Part 11): the form to open, a step to change, a household
 * to be saved. A name and milliseconds, in memory only; nothing of what was typed.
 */
export const MARKS = ['add_household', 'step', 'save'] as const;
export type Mark = (typeof MARKS)[number];

export interface Timing {
  /** At the tap. */
  begin(mark: Mark): void;
  /** What was begun is on the screen now. */
  drawn(): void;
  /** What was begun led nowhere. */
  forget(): void;
  taken(): Readonly<Record<Mark, readonly number[]>>;
}

/** Enough for a median, and no more. */
const KEPT = 100;

export function createTiming(now: () => number): Timing {
  const taken: Record<Mark, number[]> = { add_household: [], step: [], save: [] };
  let begun: { readonly mark: Mark; readonly at: number } | null = null;
  return {
    begin(mark) {
      begun = { mark, at: now() };
    },
    drawn() {
      if (begun === null) return;
      const { mark, at } = begun;
      begun = null;
      taken[mark] = [...taken[mark], Math.round(now() - at)].slice(-KEPT);
    },
    forget() {
      begun = null;
    },
    taken: () => taken,
  };
}

export function median(taken: readonly number[]): number | null {
  const sorted = [...taken].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const high = sorted[middle];
  if (high === undefined) return null;
  const low = sorted[sorted.length % 2 === 0 ? middle - 1 : middle] ?? high;
  return Math.round((low + high) / 2);
}
