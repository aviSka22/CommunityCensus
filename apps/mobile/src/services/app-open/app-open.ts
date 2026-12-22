/** Enough for the median of ten starts, which is what the plan asks for. */
const KEPT = 10;

export interface AppOpenParts {
  /** Milliseconds since the phone started the app's process. Null where it cannot say. */
  readonly sinceStart: () => number | null;
  /** A text that outlives the app. It may fail: nothing depends on it. */
  readonly kept: { read(): string; write(text: string): void };
}

export interface AppOpen {
  /** Home stands with its count. Only the first page after a start is timed. */
  drawn(): void;
  /** Another page came first, so this start has nothing to tell. */
  passOver(): void;
  /** Of the last starts, the newest last. Whole milliseconds. */
  taken(): readonly number[];
}

/** How long the app takes from the start of its process to Home (S09). */
export function createAppOpen({ sinceStart, kept }: AppOpenParts): AppOpen {
  let isOver = false;

  function taken(): readonly number[] {
    try {
      const said: unknown = JSON.parse(kept.read());
      return Array.isArray(said) && said.every(Number.isSafeInteger) ? (said as number[]) : [];
    } catch {
      return [];
    }
  }

  return {
    taken,
    passOver() {
      isOver = true;
    },
    drawn() {
      if (isOver) return;
      isOver = true;
      const took = sinceStart();
      if (took === null) return;
      try {
        kept.write(JSON.stringify([...taken(), Math.round(took)].slice(-KEPT)));
      } catch {
        // A full phone loses this one time and nothing else.
      }
    },
  };
}
