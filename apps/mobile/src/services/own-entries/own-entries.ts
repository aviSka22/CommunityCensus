import type { Answer, Client } from '@/network/client';
import { villageNames } from '@/services/entries/list';
import type { Named, Places } from '@/services/places/types';
import type { RecordStore } from '@/services/record-store/store';
import { onContact } from '@/services/sync/contact';
import type { Engine } from '@/services/sync/engine';
import type { EngineClock } from '@/services/sync/scheduler';

type Page = Answer<'get', '/v1/me/entries'>;

/**
 * A household of the member that the server has and this phone has not: it was collected on
 * another phone, or before the app was installed again. The server never says a name, a number or
 * an answer here.
 */
export interface OwnEntry {
  readonly id: string;
  /** Null where the server could not read the household. So are the next two. */
  readonly reference: string | null;
  readonly village: Named['names'] | null;
  /** The day in India, by the clock of the phone that saved it. */
  readonly collectedOn: string | null;
  readonly status: Page['items'][number]['status'];
}

export interface OwnEntriesState {
  /** How many of them there are. Null until the server has said so. */
  readonly elsewhere: number | null;
  /** The newest first, as far as the member has gone down. */
  readonly entries: readonly OwnEntry[];
  /** There are more behind them. */
  readonly hasMore: boolean;
  /** The server's own time, when it was asked last. */
  readonly at: string | null;
  readonly isAsking: boolean;
  /** It could not be asked. What it said before still stands. */
  readonly hasFailed: boolean;
}

/** The part of the member's file that is asked what stands in it. Nothing is ever written there. */
type Here = Pick<RecordStore, 'memberId' | 'countByState' | 'entries'>;

export interface OwnEntriesParts {
  readonly server: Pick<Client, 'send'>;
  /** What is open on this phone. The app's local store is one. */
  readonly open: {
    readonly records: () => Here | null;
    readonly keptWaiting: () => number;
  };
  readonly places: Pick<Places, 'get'>;
  /** True only when the phone knows that it has no network. */
  readonly isOffline: () => Promise<boolean>;
  readonly clock: Pick<EngineClock, 'elapsed'>;
}

const NOTHING: OwnEntriesState = {
  ...{ elsewhere: null, entries: [], hasMore: false, at: null },
  ...{ isAsking: false, hasFailed: false },
};

/** So many more of them are looked for each time that the member comes to the end. */
const ROWS = 20;
/** The most that the server gives at once. Among them are also those that stand on the phone. */
const PAGE = 100;
/** The page asks again when it is opened later than this. */
const FRESH_MS = 5 * 60 * 1000;
/** While households go out, the number of those that the server has changes under the question. */
const MOST_TRIES = 3;

/**
 * What only the server knows of a member's own households (S18). It is asked for a number first,
 * in one small question, because for most members there is nothing more: then no list is ever
 * asked for. All of it is in memory alone, and goes with whoever signs out or signs in.
 */
export function createOwnEntries(parts: OwnEntriesParts) {
  const { server, open, places, isOffline, clock } = parts;
  const listeners = new Set<() => void>();
  let state = NOTHING;
  /** Whose file `state` is about. */
  let of: Here | null = null;
  /** How it stood on the phone when the server was asked last, and when that was. */
  let asked: { readonly waiting: number; readonly kept: number; readonly elapsed: number } | null =
    null;
  /** Where the next page of the list begins. Undefined before the first. */
  let cursor: string | undefined;
  let counting: Promise<void> | null = null;
  let listing: Promise<void> | null = null;

  function set(change: Partial<OwnEntriesState>): void {
    state = { ...state, ...change };
    listeners.forEach((listener) => listener());
  }
  /** Another member has signed in, or nobody is. What was said is for the one before alone. */
  function follow(): Here | null {
    const records = open.records();
    if (records !== of) {
      [of, asked, cursor, counting, listing] = [records, null, undefined, null, null];
      if (state !== NOTHING) set(NOTHING);
    }
    return records;
  }

  const ask = ({ memberId }: Here, query: { limit: number; cursor?: string }): Promise<Page> =>
    server.send('get', '/v1/me/entries', { as: { member: memberId }, query });

  /** Those of the open file that the server has, and those that it may have without a receipt. */
  async function onPhone(records: Here) {
    const { saved: waiting, ...sent } = await records.countByState();
    return { waiting, sent: Object.values(sent).reduce((sum, count) => sum + count, 0) };
  }

  async function countThem(records: Here): Promise<void> {
    set({ isAsking: true });
    try {
      if (await isOffline()) throw new Error('No network.');
      let before = await onPhone(records);
      for (let tries = 1; ; tries += 1) {
        const { total, server_time: at } = await ask(records, { limit: 1 });
        const now = await onPhone(records);
        if (of !== records) return;
        if (now.sent !== before.sent && tries < MOST_TRIES) {
          before = now;
          continue;
        }
        asked = { waiting: now.waiting, kept: open.keptWaiting(), elapsed: clock.elapsed() };
        return set({
          elsewhere: Math.max(0, total - now.sent),
          ...{ at, isAsking: false, hasFailed: false },
        });
      }
    } catch {
      if (of === records) set({ isAsking: false, hasFailed: true });
    }
  }

  /** Goes on through the pages of the server until there are so many of them, or no more. */
  async function listThem(records: Here, isAnew: boolean): Promise<void> {
    const target = isAnew ? ROWS : state.entries.length + ROWS;
    let found: readonly OwnEntry[] = isAnew ? [] : state.entries;
    let next = isAnew ? undefined : cursor;
    const villageOf = villageNames(places);
    set({ isAsking: true });
    try {
      for (;;) {
        const page = await ask(records, { limit: PAGE, cursor: next });
        const here = await records.entries.whichAreHere(page.items.map((item) => item.record_id));
        const known = new Set(found.map(({ id }) => id));
        const isNew = ({ record_id: id }: Page['items'][number]) => !here.has(id) && !known.has(id);
        const more = await Promise.all(
          page.items.filter(isNew).map(async (item) => ({
            ...{ id: item.record_id, reference: item.reference, status: item.status },
            ...{ village: await villageOf(item.village_id), collectedOn: item.collected_on },
          })),
        );
        if (of !== records) return;
        found = [...found, ...more];
        next = page.next_cursor ?? undefined;
        const isWhole = next === undefined || found.length >= (state.elsewhere ?? 0);
        if (!isWhole && found.length < target) continue;
        cursor = next;
        return set({
          ...{ entries: found, hasMore: !isWhole, at: page.server_time },
          ...{ isAsking: false, hasFailed: false },
        });
      }
    } catch {
      if (of === records) set({ isAsking: false, hasFailed: true });
    }
  }

  /** One question at a time, whoever wants the answer. */
  function count(): Promise<void> {
    const records = follow();
    if (records === null) return Promise.resolve();
    counting ??= countThem(records).finally(() => {
      if (of === records) counting = null;
    });
    return counting;
  }
  function more(isAnew = false): Promise<void> {
    const records = follow();
    if (records === null || (!isAnew && !state.hasMore)) return Promise.resolve();
    listing ??= listThem(records, isAnew).finally(() => {
      if (of === records) listing = null;
    });
    return listing;
  }

  return {
    state: (): OwnEntriesState => (open.records() === of ? state : NOTHING),
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    /** For the own count: how many of the member's households are not on this phone. */
    elsewhere: (): number => (open.records() === of ? (state.elsewhere ?? 0) : 0),

    /** The page that lists them is in front. It asks again after some minutes, or when told to. */
    async list({ isAskedFor = false } = {}): Promise<void> {
      const records = follow();
      const isFresh = asked !== null && clock.elapsed() - asked.elapsed < FRESH_MS;
      if (!isFresh || state.hasFailed || isAskedFor) await count();
      if (of !== records || state.hasFailed || !state.elsewhere) return;
      if (!isFresh || isAskedFor || state.entries.length === 0) await more(true);
    },
    more: (): Promise<void> => more(),

    /**
     * From here on the number is asked for once in a run of the app, after the households have
     * gone, and once more only where it may not hold any more: something waited at that time, of
     * which the server may have had one already, or a file that was set aside has given its
     * households up since. Gives what ends that.
     */
    start(engine: Pick<Engine, 'subscribe'>): () => void {
      return onContact(engine, () => {
        const records = follow();
        const holds = asked !== null && asked.waiting === 0 && open.keptWaiting() >= asked.kept;
        if (records !== null && !holds) void count();
      });
    },
  };
}
export type OwnEntries = ReturnType<typeof createOwnEntries>;
