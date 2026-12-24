import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import type { PhoneFolder } from '@/storage/node/phone';

import { FORMAT } from './file';
import { namedIn } from './place';
import { createPlaces, type HeldPlaces } from './store';
import { LEVELS, type PlaceRow, type Places } from './types';
import type { PlacesPage } from './update';

/** For the tests of this service and of those above it. */

/** The list that the app of this checkout carries. `tools/load-places/build-bundle` writes it. */
export const appList = () => join(__dirname, '../../../assets/places/places.db');

/** What a small list has of it: enough that every level has a neighbour, and all that is retired. */
const SMALL = `
  CREATE TEMP TABLE chosen AS SELECT row_id FROM app.place WHERE level = 'state'
    OR (level = 'district' AND name_en IN ('Mysuru', 'Bengaluru North', 'Bengaluru Urban'))
    OR status = 'retired';
  INSERT INTO chosen SELECT row_id FROM app.place WHERE level = 'taluk'
    AND name_en IN ('Mysuru', 'Nanjangud', 'Bengaluru North');
  INSERT INTO chosen SELECT row_id FROM (
    SELECT row_id, row_number() OVER (PARTITION BY taluk_row ORDER BY row_id) AS at FROM app.place
    WHERE level = 'hobli' AND status = 'active' AND taluk_row IN (SELECT row_id FROM chosen)
  ) WHERE at <= 2;
  INSERT INTO chosen SELECT row_id FROM (
    SELECT row_id, row_number() OVER (PARTITION BY hobli_row ORDER BY row_id) AS at FROM app.place
    WHERE level IN ('village', 'ward') AND hobli_row IN (SELECT row_id FROM chosen)
  ) WHERE at <= 6;
  INSERT INTO place SELECT * FROM app.place WHERE row_id IN (SELECT row_id FROM chosen);
  INSERT INTO place_alias SELECT * FROM app.place_alias
    WHERE place_row IN (SELECT row_id FROM chosen);
  INSERT INTO place_word SELECT * FROM app.place_word
    WHERE place_row IN (SELECT row_id FROM chosen);
  INSERT INTO place_meta SELECT * FROM app.place_meta;
`;

const made: string[] = [];
const { afterAll: whenTheFileIsDone } = globalThis as { afterAll?: (act: () => void) => void };
whenTheFileIsDone?.(() => {
  for (const folder of made) rmSync(folder, { recursive: true, force: true });
});

/** A list that an app could carry: the small one, with what else is changed in it. */
export function carriedList(...changes: readonly string[]): string {
  const folder = mkdtempSync(join(tmpdir(), 'places-'));
  made.push(folder);
  const path = join(folder, 'places.db');
  const list = new DatabaseSync(path);
  list.exec(`ATTACH '${appList()}' AS app`);
  const tables = list.prepare('SELECT sql FROM app.sqlite_master WHERE sql IS NOT NULL').all();
  for (const statement of [
    ...tables.map(({ sql }) => String(sql)),
    ...[SMALL, `PRAGMA user_version = ${FORMAT}`, ...changes],
  ]) {
    list.exec(statement);
  }
  list.close();
  return path;
}

/** The app is started on this phone, with the list that it carries. */
export const startPlaces = (phone: PhoneFolder, carried: string): HeldPlaces =>
  createPlaces({ ...phone.parts(), carried: phone.carrying(carried) });

/** A place, and each that it lies in: from the district down to itself. */
export function chainOf(place: PlaceRow): readonly PlaceRow[] {
  const outer: PlaceRow[] = [];
  const within = { district: null, taluk: null, hobli: null };
  for (const level of ['district', 'taluk', 'hobli'] as const) {
    const named = place[level];
    if (named === null) break;
    outer.push({ ...named, level, ...within, isRetired: false });
    Object.assign(within, { [level]: named });
  }
  return [...outer, place];
}

/** A list in memory, for tests that are not about it: these places and what they lie in. */
export function placesIn(chosen: () => readonly PlaceRow[]): Places {
  const all = () => [
    ...new Map(chosen().flatMap((one) => chainOf(one).map((place) => [place.id, place]))).values(),
  ];
  const find = (id: string) => all().find((place) => place.id === id) ?? null;
  return {
    get: async (id) => find(id),
    stillOffered: async ({ village_id, hobli_id, taluk_id, district_id }) =>
      [village_id, hobli_id, taluk_id, district_id]
        .map(find)
        .find((place) => place?.isRetired === false) ?? null,
    async search(typed, { level, within }) {
      const isFound = (place: PlaceRow) =>
        !place.isRetired &&
        namedIn(place, level)?.id === place.id &&
        (within === undefined || LEVELS.some((outer) => namedIn(place, outer)?.id === within)) &&
        Object.values(place.names).some((name) => name.includes(typed));
      return { places: all().filter(isFound), isCut: false };
    },
    about: async () => ({ listId: 'made-up', version: 1, count: all().length }),
  };
}

/** The ID in the form that the server gives it, or nothing. */
const idOf = (table: string) => {
  const part = (from: number, length: number) =>
    `substr(lower(hex(${table}.id)), ${from}, ${length})`;
  return `iif(${table}.id IS NULL, NULL, ${[part(1, 8), part(9, 4), part(13, 4), part(17, 4), part(21, 12)].join(`||'-'||`)})`;
};

export type PlaceSent = PlacesPage['areas'][number];
export type AliasSent = PlacesPage['aliases'][number];

/** Everything that a file of places says, in the words of the server, in the order of the IDs. */
export function listIn(path: string) {
  const database = new DatabaseSync(path, { readOnly: true });
  const all = <Row>(statement: string) => database.prepare(statement).all() as Row[];
  try {
    const [held] = all<{ list_id: string; version: number }>('SELECT * FROM place_meta');
    if (held === undefined) throw new Error('The file holds no list.');
    return {
      listId: held.list_id,
      version: held.version,
      places: all<PlaceSent>(
        `SELECT ${idOf('p')} AS id, p.level, ${idOf('a')} AS parent_id, ${idOf('d')} AS district_id,
           ${idOf('t')} AS taluk_id, ${idOf('h')} AS hobli_id, p.name_kn, p.name_en, p.status,
           p.changed_in
         FROM place p LEFT JOIN place a ON a.row_id = p.parent_row
           LEFT JOIN place d ON d.row_id = p.district_row LEFT JOIN place t ON t.row_id = p.taluk_row
           LEFT JOIN place h ON h.row_id = p.hobli_row ORDER BY p.id`,
      ),
      aliases: all<Pick<AliasSent, 'id' | 'area_id' | 'alias'>>(
        `SELECT ${idOf('x')} AS id, ${idOf('p')} AS area_id, x.alias FROM place_alias x
           JOIN place p ON p.row_id = x.place_row ORDER BY x.id`,
      ),
      /** By the place that each finds, because the rows are numbered in every file anew. */
      words: all<object>(
        `SELECT ${idOf('p')} AS id, w.level, ${idOf('t')} AS taluk_id, ${idOf('d')} AS district_id,
           w.word_key, w.from_alias, w.first_word
         FROM place_word w JOIN place p ON p.row_id = w.place_row
           LEFT JOIN place t ON t.row_id = w.taluk_row LEFT JOIN place d ON d.row_id = w.district_row
         ORDER BY p.id, w.from_alias, w.word_key`,
      ),
      aside: all<{ rows: number }>(
        'SELECT (SELECT count(*) FROM place_staging) + (SELECT count(*) FROM alias_staging) AS rows',
      )[0]?.rows,
    };
  } finally {
    database.close();
  }
}

type Refusal = readonly [status: number, code: string];
type Changed = readonly [key: string, row: { area: PlaceSent } | { alias: AliasSent }];

/**
 * `GET /v1/reference/places` as far as a phone can tell. Its first version is what a file holds
 * that some app carries.
 */
export class FakePlaces {
  /** Whose each access token is. */
  readonly sessions = new Map<string, string>();
  /** Every question, in the order in which they came. */
  readonly asked: { readonly since: number; readonly after: string | null }[] = [];
  /** Of places and aliases together. */
  pageSize = 500;
  /** What leaves in place of the page, now or later. What it throws is a lost connection. */
  reply: (page: PlacesPage) => unknown = (page) => page;
  listId: string;
  version: number;
  readonly #places = new Map<string, PlaceSent>();
  readonly #aliases = new Map<string, AliasSent>();

  constructor(path: string) {
    const { listId, version, places, aliases } = listIn(path);
    this.listId = listId;
    this.version = version;
    for (const place of places) this.#places.set(place.id, place);
    for (const alias of aliases) {
      this.#aliases.set(alias.id, { ...alias, status: 'active', changed_in: version });
    }
  }

  /** The operator loads the next version. What is given of a row that is there changes in it. */
  load(
    places: readonly (Partial<PlaceSent> & { readonly id: string })[],
    aliases: readonly (Partial<AliasSent> & { readonly id: string })[] = [],
  ): void {
    const changed_in = ++this.version;
    for (const place of places) {
      const before = this.#places.get(place.id) ?? { status: 'active' };
      this.#places.set(place.id, { ...before, ...place, changed_in } as PlaceSent);
    }
    for (const alias of aliases) {
      const before = this.#aliases.get(alias.id) ?? { status: 'active' };
      this.#aliases.set(alias.id, { ...before, ...alias, changed_in } as AliasSent);
    }
  }

  /** The first one of this name. A district and its taluk are often called the same. */
  named(name: string, level?: PlaceSent['level']): PlaceSent {
    const place = [...this.#places.values()].find(
      (one) => one.name_en === name && (level ?? one.level) === one.level,
    );
    if (place === undefined) throw new Error(`No place is called ${name}.`);
    return place;
  }

  /** What the server answers, or why it does not. */
  page(listId: string, since: number, after: string | null): PlacesPage | Refusal {
    if (listId !== this.listId) return [409, 'list_mismatch'];
    if (since > this.version) return [400, 'bad_marker'];
    const key = ({ changed_in, id }: { changed_in: number; id: string }) =>
      `${String(changed_in).padStart(6, '0')}.${id}`;
    const all: Changed[] = [
      ...[...this.#places.values()].map((area) => [key(area), { area }] as const),
      ...[...this.#aliases.values()].map((alias) => [key(alias), { alias }] as const),
    ];
    const from = after ?? key({ changed_in: since, id: 'z' });
    const changed = all.filter(([at]) => at > from).sort(([a], [b]) => (a < b ? -1 : 1));
    const sent = changed.slice(0, this.pageSize);
    return {
      list_id: this.listId,
      version: this.version,
      has_more: changed.length > sent.length,
      next_after: sent.at(-1)?.[0] ?? null,
      areas: sent.flatMap(([, row]) => ('area' in row ? [row.area] : [])),
      aliases: sent.flatMap(([, row]) => ('alias' in row ? [row.alias] : [])),
    };
  }

  readonly fetch = async (url: unknown, init?: RequestInit): Promise<Response> => {
    const { pathname, searchParams } = new URL(String(url));
    if (pathname !== '/v1/reference/places') throw new Error(`Not for the places: ${pathname}`);
    const token = new Headers(init?.headers).get('Authorization')?.replace('Bearer ', '') ?? '';
    const since = Number(searchParams.get('since'));
    const after = searchParams.get('after');
    this.asked.push({ since, after });
    // Whoever asks without an end gets no answer any more: a test must be able to fail by it.
    if (this.asked.length > 300) throw new TypeError('Asked without an end.');
    const answer: PlacesPage | Refusal = this.sessions.has(token)
      ? this.page(searchParams.get('list_id') ?? '', since, after)
      : [401, 'sign_in_required'];
    if ('areas' in answer) return say(200, await this.reply(answer));
    const [status, code] = answer;
    return say(status, { error: { code, message: { kn: 'ಇಲ್ಲ.', en: 'No.' } } });
  };
}

const say = (status: number, body: unknown) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });

/** Every page that the server has for this phone, applied one after the other. */
export async function updateFrom(server: FakePlaces, places: HeldPlaces): Promise<void> {
  const update = await places.beginUpdate();
  let after: string | null = null;
  for (;;) {
    const page: PlacesPage | Refusal = server.page(update.listId, update.version, after);
    if (!('areas' in page)) throw new Error(`The server refuses: ${page.join(' ')}`);
    await update.apply(page);
    if (!page.has_more) return;
    after = page.next_after;
  }
}
