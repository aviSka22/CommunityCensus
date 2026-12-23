import type { Place } from '@/services/record-store/types';
import type { Transaction } from '@/storage/database';

import type { Named, PlaceRow } from './types';

/** IDs stand in the file as 16 bytes, and everywhere else as text. */
export const FROM_ID = `unhex(?, '-')`;

const named = (table: string, as: string) =>
  `lower(hex(${table}.id)) AS ${as}, ${table}.name_kn AS ${as}_kn, ${table}.name_en AS ${as}_en`;

/** Neither is what lies in a place that is retired. */
export const IS_OFFERED = ['p', 'd', 't', 'h']
  .map((table) => `ifnull(${table}.status, 'active') = 'active'`)
  .join(' AND ');

/** A place `p` with the names of what it lies in, so that nobody asks again for a line of them. */
export const PLACE = `p.level AS level, (${IS_OFFERED}) AS is_offered, ${named('p', 'place')},
  ${named('d', 'district')}, ${named('t', 'taluk')}, ${named('h', 'hobli')}`;
export const WITH_ABOVE = `LEFT JOIN place d ON d.row_id = p.district_row
  LEFT JOIN place t ON t.row_id = p.taluk_row LEFT JOIN place h ON h.row_id = p.hobli_row`;

type As = 'place' | 'district' | 'taluk' | 'hobli';
type Names = Readonly<Record<`${As}_${'kn' | 'en'}`, string>>;
export type Row = Names &
  Readonly<Record<As, string>> & { readonly level: PlaceRow['level']; readonly is_offered: number };

const uuidOf = (hex: string) => hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
const oneOf = (row: Row, as: As): Named => ({
  id: uuidOf(row[as]),
  names: { kn: row[`${as}_kn`], en: row[`${as}_en`] },
});
/** Where a place lies in none, SQLite makes empty text of the bytes that are not there. */
const above = (row: Row, as: As) => (row[as] === '' ? null : oneOf(row, as));

export const placeIn = (row: Row): PlaceRow => ({
  ...oneOf(row, 'place'),
  level: row.level,
  district: above(row, 'district'),
  taluk: above(row, 'taluk'),
  hobli: above(row, 'hobli'),
  isRetired: row.is_offered !== 1,
});

type Reading = Pick<Transaction, 'all'>;

export async function placeWith(from: Reading, id: string): Promise<PlaceRow | null> {
  const [row] = await from.all<Row>(
    `SELECT ${PLACE} FROM place p ${WITH_ABOVE} WHERE p.id = ${FROM_ID}`,
    id,
  );
  return row === undefined ? null : placeIn(row);
}

export async function stillOfferedIn(from: Reading, place: Place): Promise<PlaceRow | null> {
  // From the narrowest to the widest.
  const ids = [place.village_id, place.hobli_id, place.taluk_id, place.district_id];
  const rows = await from.all<Row>(
    `SELECT ${PLACE} FROM place p ${WITH_ABOVE}
     WHERE ${IS_OFFERED} AND p.id IN (${ids.map(() => FROM_ID).join(', ')})`,
    ...ids,
  );
  const offered = new Map(rows.map(placeIn).map((one) => [one.id, one]));
  return ids.map((id) => offered.get(id)).find((one) => one !== undefined) ?? null;
}
