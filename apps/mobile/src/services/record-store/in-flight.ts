import type { Database } from '@/storage/database';

import { move } from './moves';

/**
 * The households that are in a request, for one open file. Sending is known here alone: on the
 * storage they are Saved, so an app that was ended has nothing on its way (sync-protocol section 3).
 */
export interface InFlight {
  has(recordId: string): boolean;
  ids(): readonly string[];
  /**
   * When it is in no request any more; at once where it is in none. Its state is then read again: a
   * receipt may have come.
   */
  whenSettled(recordId: string): Promise<void>;
  /** A run picked them. */
  take(recordIds: readonly string[]): void;
  /** Their request is over, and all that came of it is on the storage, or nothing. */
  letGo(recordIds: readonly string[]): void;
}

const registries = new WeakMap<Database, InFlight>();

/**
 * One for each open file, whoever works on it: a member who signs in again gets a second store on
 * the same file, and what the first one has on its way must not be opened to be changed there.
 */
export function inFlightIn(database: Database): InFlight {
  const known = registries.get(database) ?? createInFlight();
  registries.set(database, known);
  return known;
}

export function createInFlight(): InFlight {
  const away = new Map<string, { settled: Promise<void>; settle: () => void }>();

  return {
    has: (recordId) => away.has(recordId),
    ids: () => [...away.keys()],
    whenSettled: (recordId) => away.get(recordId)?.settled ?? Promise.resolve(),
    take(recordIds) {
      move('saved', 'sending');
      for (const recordId of recordIds) {
        if (away.has(recordId)) continue;
        let settle = (): void => undefined;
        const settled = new Promise<void>((resolve) => (settle = resolve));
        away.set(recordId, { settled, settle });
      }
    },
    letGo(recordIds) {
      // Where a receipt was kept, `applyMove` has made the other move by now.
      move('sending', 'saved');
      for (const recordId of recordIds) {
        const gone = away.get(recordId);
        away.delete(recordId);
        gone?.settle();
      }
    },
  };
}
