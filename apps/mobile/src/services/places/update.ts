import type { Answer } from '@/network/client';
import { wordKeys } from '@/services/text/word-keys';
import type { Transaction } from '@/storage/database';

/** What the server answers when it is asked for the places that changed after a version. */
export type PlacesPage = Answer<'get', '/v1/reference/places'>;

/** From the widest to the narrowest. */
const LEVELS = ['state', 'district', 'taluk', 'hobli', 'village', 'ward'];

/** Places whose words are made anew at a time, so that a whole list never stands in memory. */
const AT_A_TIME = 500;

const text = (name: string) => `value ->> '${name}'`;
const id = (name: string) => `unhex(${text(name)}, '-')`;

/** One page beside the list. Of two rows with one ID the later counts. */
export async function putAside(transaction: Transaction, page: PlacesPage): Promise<void> {
  await transaction.run(
    `INSERT OR REPLACE INTO place_staging (id, level, parent_id, district_id, taluk_id, hobli_id,
       name_kn, name_en, status, changed_in)
     SELECT ${id('id')}, ${text('level')}, ${id('parent_id')}, ${id('district_id')},
       ${id('taluk_id')}, ${id('hobli_id')}, ${text('name_kn')}, ${text('name_en')},
       ${text('status')}, ${text('changed_in')} FROM json_each(?)`,
    JSON.stringify(page.areas),
  );
  await transaction.run(
    `INSERT OR REPLACE INTO alias_staging (id, area_id, alias, status, changed_in)
     SELECT ${id('id')}, ${id('area_id')}, ${text('alias')}, ${text('status')},
       ${text('changed_in')} FROM json_each(?)`,
    JSON.stringify(page.aliases),
  );
}

export async function dropWhatIsAside(transaction: Transaction): Promise<void> {
  await transaction.run('DELETE FROM place_staging');
  await transaction.run('DELETE FROM alias_staging');
}

/** Everything that is aside takes its place in the list, with the version that it makes. */
export async function takeOver(transaction: Transaction, version: number): Promise<void> {
  await takePlaces(transaction);
  await takeAliases(transaction);
  await mustBeWhole(transaction);
  await makeWords(transaction);
  await transaction.run('UPDATE place_meta SET version = ?', version);
  await dropWhatIsAside(transaction);
}

async function takePlaces(transaction: Transaction): Promise<void> {
  // The level of a place and what it lies in never change (PA-49).
  await transaction.run(
    `UPDATE place SET name_kn = new.name_kn, name_en = new.name_en, status = new.status,
       changed_in = new.changed_in FROM place_staging new WHERE new.id = place.id`,
  );
  // What a place lies in is there before it, in whatever order the two came.
  for (const level of LEVELS) {
    await transaction.run(
      `INSERT INTO place (id, level, parent_row, district_row, taluk_row, hobli_row, name_kn,
         name_en, status, changed_in)
       SELECT new.id, new.level, a.row_id, d.row_id, t.row_id, h.row_id, new.name_kn, new.name_en,
         new.status, new.changed_in
       FROM place_staging new LEFT JOIN place a ON a.id = new.parent_id
         LEFT JOIN place d ON d.id = new.district_id LEFT JOIN place t ON t.id = new.taluk_id
         LEFT JOIN place h ON h.id = new.hobli_id
       WHERE new.level = ? AND new.id NOT IN (SELECT id FROM place)`,
      level,
    );
  }
}

async function takeAliases(transaction: Transaction): Promise<void> {
  await transaction.run(
    `INSERT OR REPLACE INTO place_alias (id, place_row, alias)
     SELECT new.id, p.row_id, new.alias FROM alias_staging new JOIN place p ON p.id = new.area_id
     WHERE new.status = 'active'`,
  );
  await transaction.run(
    `DELETE FROM place_alias WHERE id IN (SELECT id FROM alias_staging WHERE status <> 'active')`,
  );
}

/** A place that lies in one that nobody knows could never be chosen: then nothing is taken over. */
async function mustBeWhole(transaction: Transaction): Promise<void> {
  const [wrong] = await transaction.all<{ count: number }>(
    `SELECT (
       SELECT count(*) FROM place_staging new LEFT JOIN place p ON p.id = new.id
       WHERE p.row_id IS NULL
         OR (new.parent_id IS NULL, new.district_id IS NULL, new.taluk_id IS NULL,
           new.hobli_id IS NULL)
         <> (p.parent_row IS NULL, p.district_row IS NULL, p.taluk_row IS NULL, p.hobli_row IS NULL)
     ) + (
       SELECT count(*) FROM alias_staging WHERE area_id NOT IN (SELECT id FROM place)
     ) AS count`,
  );
  if (wrong?.count !== 0) throw new Error(`${wrong?.count} places lie in none that is known.`);
}

interface Renamed {
  readonly row: number;
  readonly level: string;
  readonly taluk: number;
  readonly district: number;
  readonly kn: string;
  readonly en: string;
  /** A list in JSON. */
  readonly aliases: string;
}

/** Each word once, and whether one of the texts begins with it. */
function wordsOf(texts: readonly string[]): readonly (readonly [word: string, isFirst: boolean])[] {
  const begins = new Map<string, boolean>();
  for (const one of texts) {
    wordKeys(one).forEach((word, at) => begins.set(word, begins.get(word) === true || at === 0));
  }
  return [...begins];
}

const wordRows = ({ row, level, taluk, district, kn, en, aliases }: Renamed) =>
  [[kn, en], JSON.parse(aliases) as string[]].flatMap((texts, fromAlias) =>
    wordsOf(texts).map(([word, isFirst]) => {
      return [level, taluk, word, row, fromAlias, isFirst ? 1 : 0, district];
    }),
  );

/** By the rule that the app's own list is built with (`tools/load-places/bundle.py`). */
async function makeWords(transaction: Transaction): Promise<void> {
  // It is this connection's own, and is gone with it.
  await transaction.run('CREATE TEMP TABLE touched (row_id INTEGER PRIMARY KEY)');
  await transaction.run(
    `INSERT INTO touched SELECT row_id FROM place
     WHERE id IN (SELECT id FROM place_staging UNION SELECT area_id FROM alias_staging)`,
  );
  await transaction.run('DELETE FROM place_word WHERE place_row IN (SELECT row_id FROM touched)');
  let last = 0;
  for (;;) {
    const places = await transaction.all<Renamed>(
      `SELECT row_id AS row, level, coalesce(taluk_row, 0) AS taluk,
         coalesce(district_row, 0) AS district, name_kn AS kn, name_en AS en,
         (SELECT json_group_array(alias) FROM place_alias WHERE place_row = p.row_id) AS aliases
       FROM touched JOIN place p USING (row_id)
       WHERE status = 'active' AND row_id > ? ORDER BY row_id LIMIT ?`,
      last,
      AT_A_TIME,
    );
    await transaction.run(
      `INSERT INTO place_word (level, taluk_row, word_key, place_row, from_alias, first_word,
         district_row)
       SELECT value ->> 0, value ->> 1, value ->> 2, value ->> 3, value ->> 4, value ->> 5,
         value ->> 6 FROM json_each(?)`,
      JSON.stringify(places.flatMap(wordRows)),
    );
    const end = places.at(-1);
    if (end === undefined || places.length < AT_A_TIME) return;
    last = end.row;
  }
}
