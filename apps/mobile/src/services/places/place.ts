import type { Language } from '@/i18n';
import type { Place } from '@/services/record-store/types';

import { LEVELS, type Level, type Named, type PlaceRow } from './types';

/** The four rows of the Place page are filled from one place: what it is, and what it lies in. */
export function namedIn(place: PlaceRow | null, level: Level): Named | null {
  if (place === null) return null;
  const own = place.level === 'ward' ? 'village' : place.level;
  if (own === level) return place;
  // Nothing lies in a village.
  return level === 'village' ? null : place[level];
}

/** The IDs that a household carries. Null for a place that is no village and no ward, and for none. */
export function placeOf(place: PlaceRow | null): Place | null {
  const [district, taluk, hobli, village] = LEVELS.map((level) => namedIn(place, level)?.id);
  if (!district || !taluk || !hobli || !village) return null;
  return { district_id: district, taluk_id: taluk, hobli_id: hobli, village_id: village };
}

/** What a village or ward lies in, the nearest first. */
export const outerLine = ({ hobli, taluk, district }: PlaceRow, language: Language): string =>
  [hobli, taluk, district].flatMap((outer) => outer?.names[language] ?? []).join(', ');

/** The village or ward first, then what it lies in. */
export const placeLine = (place: PlaceRow, language: Language): string =>
  `${place.names[language]}, ${outerLine(place, language)}`;
