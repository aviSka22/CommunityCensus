import type { Language } from '@/i18n';
import { places } from '@/services/places/app-places';

import type { Action, Section } from './sections';

const SEARCHES = 100;
/** What the plan allows on the reference phone (S14). */
const LONGEST_MS = 1000;
const MOST_MORE_MB = 10;

/** What the engine of the app says of its own memory. The tests run in another one. */
interface Engine {
  getInstrumentedStats?(): { readonly js_heapSize?: number };
}
const heapSize = () =>
  typeof HermesInternal === 'undefined'
    ? undefined
    : (HermesInternal as Engine | null)?.getInstrumentedStats?.().js_heapSize;

/**
 * What somebody types when they look for a village: from one to four letters, by turns in either
 * script. Of the first taluk that the list has.
 */
async function whatIsTyped() {
  const language: Language = 'en';
  const [taluk] = (await places.search('', { level: 'taluk', language })).places;
  if (taluk === undefined) return null;
  const where = { level: 'village', within: taluk.id, language } as const;
  const { places: villages } = await places.search('', where);
  if (villages.length === 0) return null;
  const typed = Array.from({ length: SEARCHES }, (_, at) => {
    const names = villages[(at * 7) % villages.length]?.names;
    return (at % 2 === 0 ? names?.en : names?.kn)?.slice(0, 1 + (at % 4)) ?? '';
  });
  return { typed, where };
}

const searchOften: Action = {
  id: 'search-places',
  words: 'self_check.search_places',

  async run(isStillThere) {
    const asked = await whatIsTyped();
    if (asked === null) {
      return [{ id: 'search-time', words: 'self_check.search_time', value: 'none', ok: false }];
    }
    const before = heapSize();
    const taken: number[] = [];
    for (const typed of asked.typed) {
      if (!isStillThere()) return [];
      const start = performance.now();
      await places.search(typed, asked.where);
      taken.push(performance.now() - start);
    }
    const after = heapSize();
    taken.sort((a, b) => a - b);
    const [median = 0, slowest = 0] = [taken[SEARCHES / 2], taken.at(-1)];
    const more = before === undefined || after === undefined ? null : (after - before) / 1024 ** 2;
    return [
      {
        id: 'search-time',
        words: 'self_check.search_time',
        value: `${median.toFixed(1)} ms, ${slowest.toFixed(1)} ms`,
        ok: slowest < LONGEST_MS,
      },
      {
        id: 'search-memory',
        words: 'self_check.search_memory',
        value: more === null ? 'not known' : `${more.toFixed(1)} MB`,
        ok: more === null ? null : more < MOST_MORE_MB,
      },
    ];
  },
};

/** Which list of places this phone has, how new it is, and how fast it is searched. */
export const placesSection: Section = {
  id: 'places',
  title: 'self_check.places',
  actions: [searchOften],

  async lines() {
    const { listId, version, count } = await places.about();
    return [
      { id: 'list', words: 'self_check.places_list', value: listId, ok: null },
      { id: 'version', words: 'self_check.places_version', value: `${version}`, ok: null },
      { id: 'count', words: 'self_check.places_count', value: `${count}`, ok: null },
    ];
  },
};
