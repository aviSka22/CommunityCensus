/**
 * How long three things take a member (Part 11): the form to open, a step to change, a household
 * to be saved. A name and milliseconds, in memory only; nothing of what was typed.
 */
export const MARKS = ['add_household', 'step', 'save'] as const;
export type Mark = (typeof MARKS)[number];

export interface Timing<Name extends string = Mark> {
  /** At the tap. */
  begin(mark: Name): void;
  /** What was begun is on the screen now. */
  drawn(): void;
  /** What was begun led nowhere. */
  forget(): void;
  taken(): Readonly<Record<Name, readonly number[]>>;
}

/** Enough for a median, and no more. */
const KEPT = 100;

/** Of other things than these three, by the names that they are given. */
export function timingOf<Name extends string>(
  names: readonly Name[],
  now: () => number,
): Timing<Name> {
  const taken = Object.fromEntries(names.map((name) => [name, []])) as unknown as Record<
    Name,
    number[]
  >;
  let begun: { readonly mark: Name; readonly at: number } | null = null;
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
export const createTiming = (now: () => number): Timing => timingOf(MARKS, now);

export function median(taken: readonly number[]): number | null {
  const sorted = [...taken].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const high = sorted[middle];
  if (high === undefined) return null;
  const low = sorted[sorted.length % 2 === 0 ? middle - 1 : middle] ?? high;
  return Math.round((low + high) / 2);
}
