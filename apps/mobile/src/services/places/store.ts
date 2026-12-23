import { createDatabase, type Database } from '@/storage/database';
import { isUnreadable } from '@/storage/ports';

import {
  changeCopy,
  listIn,
  mustHaveRoom,
  openCopyToSearch,
  type ListHeld,
  type PlacesFileParts,
} from './file';
import { placeWith, stillOfferedIn } from './rows';
import { searchIn } from './search';
import type { Places } from './types';
import { dropWhatIsAside, putAside, takeOver, type PlacesPage } from './update';

/** The changes after the version that is held, page by page, from the first to the last. */
export interface PlacesUpdate extends ListHeld {
  /**
   * One page, whole or not at all. It stands beside the list until the last one is here; with that
   * one they all take their place in it, and it gets its version. Whoever stops between two pages
   * has the list as it was, and has to begin a new update. So has everybody whose pages are gone,
   * because another update has begun since or the file had to be replaced.
   */
  apply(page: PlacesPage): Promise<void>;
}

export interface HeldPlaces extends Places {
  /** Opens the list, and fails where the phone has no room for a change of it. */
  beginUpdate(): Promise<PlacesUpdate>;
}

export function createPlaces(parts: PlacesFileParts): HeldPlaces {
  let held: Promise<Database> | null = null;
  /** SQLite called the copy corrupt while it was in use. */
  let isDamaged = false;
  /** The update whose pages stand beside the list. */
  let current: PlacesUpdate | null = null;
  let last: Promise<unknown> = Promise.resolve();

  /** What writes into the file, or puts another one in its place, comes one after the other. */
  function inTurn<T>(work: () => Promise<T>): Promise<T> {
    const turn = last.then(work);
    last = turn.catch(() => undefined);
    return turn;
  }

  /** Opened by the first who asks, and tried again after a failure. */
  function open(): Promise<Database> {
    held ??= inTurn(async () => {
      try {
        const connection = await openCopyToSearch(parts, isDamaged);
        isDamaged = false;
        return createDatabase(connection);
      } catch (error) {
        held = null;
        throw error;
      }
    });
    return held;
  }

  /** The app's own list takes the place of a copy that cannot be read any more. */
  async function letGo(copy: Promise<Database>): Promise<void> {
    // Two who found it damaged do this once.
    if (held !== copy) return;
    held = null;
    isDamaged = true;
    current = null;
    await inTurn(async () => (await copy).close()).catch(() => undefined);
  }

  async function ask<T>(question: (database: Database) => Promise<T>, isAgain = false): Promise<T> {
    const copy = open();
    const database = await copy;
    try {
      return await question(database);
    } catch (error) {
      // Somebody else may have found it damaged, and closed it in the middle of this question.
      const isGone = held !== copy;
      if (isAgain || !(isGone || isUnreadable(error))) throw error;
      await letGo(copy);
      return ask(question, true);
    }
  }

  return {
    get: (id) => ask((database) => placeWith(database, id)),
    stillOffered: (place) => ask((database) => stillOfferedIn(database, place)),
    search: (typed, where) => ask((database) => searchIn(database, typed, where)),
    about: () =>
      ask(async (database) => {
        const [row] = await database.all<{ count: number }>('SELECT count(*) AS count FROM place');
        return { ...(await listIn(database)), count: row?.count ?? 0 };
      }),

    async beginUpdate() {
      const list = await ask(listIn);
      mustHaveRoom(parts);
      let isFirst = true;
      const update: PlacesUpdate = {
        ...list,
        async apply(page) {
          const { areas, aliases, has_more: hasMore, version } = page;
          const isNews = areas.length + aliases.length > 0 || hasMore || version !== list.version;
          if (isFirst && !isNews) return;
          const copy = held;
          try {
            await inTurn(async () => {
              if (current !== update) throw new Error('The pages before this one are gone.');
              await changeCopy(parts, async (transaction) => {
                // It would never get what changed before these pages, and could not tell.
                const isEarlier = (await listIn(transaction)).version < list.version;
                if (isEarlier) throw new Error('The list that this page is for is gone.');
                if (isFirst) await dropWhatIsAside(transaction);
                await putAside(transaction, page);
                if (!hasMore) await takeOver(transaction, version);
              });
            });
          } catch (error) {
            if (copy !== null && isUnreadable(error)) await letGo(copy);
            throw error;
          }
          isFirst = false;
        },
      };
      current = update;
      return update;
    },
  };
}
