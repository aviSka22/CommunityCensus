import { typedWordKeys } from '@/services/text/word-keys';
import type { Transaction } from '@/storage/database';

import { FROM_ID, IS_OFFERED, PLACE, placeIn, WITH_ABOVE, type Row } from './rows';
import type { Found, Level, Where } from './types';

/** Of what fits a typed text. A longer list helps nobody: one letter more does. */
const MOST = 50;
const NO_LIMIT = -1;

/** What the list of each row of the page offers. */
const OFFERED: Readonly<Record<Level, string>> = {
  district: `'district'`,
  taluk: `'taluk'`,
  hobli: `'hobli'`,
  village: `'village', 'ward'`,
};

/**
 * What a search stays in. The words of one taluk stand together in the file, in their order, and so
 * do all words of one level: no search looks at every word. Of the hobli they know nothing.
 */
interface Inside {
  readonly column: 'taluk_row' | 'district_row' | null;
  readonly row: number | null;
  readonly hobli: number | null;
}
const ANYWHERE: Inside = { column: null, row: null, hobli: null };

type Reading = Pick<Transaction, 'all'>;

async function insideOf(from: Reading, id: string): Promise<Inside | null> {
  const [area] = await from.all<{ level: string; row: number; taluk: number | null }>(
    `SELECT level, row_id AS row, taluk_row AS taluk FROM place WHERE id = ${FROM_ID}`,
    id,
  );
  if (area === undefined) return null;
  const { level, row, taluk } = area;
  if (level === 'hobli') return { column: 'taluk_row', row: taluk, hobli: row };
  return { column: level === 'taluk' ? 'taluk_row' : 'district_row', row, hobli: null };
}

/** `?1` is the taluk or the district, `?2` the hobli, `?3` the limit, and the words follow. */
function statementFor({ level, language }: Where, { column }: Inside, words: number): string {
  const part = column === null ? '' : `AND ${column} = ?1`;
  const begins = (word: number) =>
    `level IN (${OFFERED[level]}) ${part}
       AND word_key >= ?${word + 4} AND word_key < ?${word + 4} || char(0x10FFFF)`;
  const others = Array.from({ length: words - 1 }, (_, other) => {
    return `AND place_row IN (SELECT place_row FROM place_word WHERE ${begins(other + 1)})`;
  });
  return `WITH fits AS (
      SELECT place_row, min(first_word = 0 OR from_alias = 1) AS is_later FROM place_word
      WHERE ${begins(0)} ${others.join(' ')}
      GROUP BY place_row
    )
    SELECT ${PLACE} FROM fits JOIN place p ON p.row_id = fits.place_row ${WITH_ABOVE}
    WHERE (?2 IS NULL OR p.hobli_row = ?2) AND ${IS_OFFERED}
    ORDER BY fits.is_later, p.name_${language} COLLATE NOCASE, p.row_id
    LIMIT ?3`;
}

/** Typed text without a word in it is as nothing: every place begins with it. */
export async function searchIn(from: Reading, typed: string, where: Where): Promise<Found> {
  const typedWords = typedWordKeys(typed);
  const isTyped = typedWords.length > 0;
  const words = isTyped ? typedWords : [''];
  const inside = where.within === undefined ? ANYWHERE : await insideOf(from, where.within);
  if (inside === null) return { places: [], isCut: false };
  const rows = await from.all<Row>(
    statementFor(where, inside, words.length),
    inside.row,
    inside.hobli,
    // One more than are shown tells that there are more.
    isTyped ? MOST + 1 : NO_LIMIT,
    ...words,
  );
  const isCut = isTyped && rows.length > MOST;
  return { places: (isCut ? rows.slice(0, MOST) : rows).map(placeIn), isCut };
}
