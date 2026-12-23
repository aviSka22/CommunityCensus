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

/** The IDs that a household carries. Null for a place that is no village and no ward. */
export function placeOf(place: PlaceRow): Place | null {
  const [district, taluk, hobli, village] = LEVELS.map((level) => namedIn(place, level)?.id);
  if (!district || !taluk || !hobli || !village) return null;
  return { district_id: district, taluk_id: taluk, hobli_id: hobli, village_id: village };
}

/** The village or ward first, then what it lies in. */
export const placeLine = (place: PlaceRow, language: Language): string =>
  LEVELS.toReversed()
    .flatMap((level) => namedIn(place, level)?.names[language] ?? [])
    .join(', ');
