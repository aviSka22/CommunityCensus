import type { Language } from '@/i18n';
import type { Place } from '@/services/record-store/types';

import fixed from './fixed-places.json';

export type { Place };

/** From the widest to the narrowest. The last one names a household's place; the others lead to it. */
export const LEVELS = ['district', 'taluk', 'hobli', 'village'] as const;
export type Level = (typeof LEVELS)[number];

export interface NamedPlace {
  readonly id: string;
  readonly level: Level;
  readonly parent: string | null;
  readonly names: Readonly<Record<Language, string>>;
}

/** Made-up places, until S14 puts the real lists behind this service. */
const PLACES: readonly NamedPlace[] = fixed.map(({ id, level, parent, en, kn }) => ({
  id,
  level: level as Level,
  parent,
  names: { en, kn },
}));
const BY_ID = new Map(PLACES.map((place) => [place.id, place]));

/** The places inside another one; the districts when it is null. */
export const list = (level: Level, parent: string | null): readonly NamedPlace[] =>
  PLACES.filter((place) => place.level === level && place.parent === parent);

export const find = (id: string): NamedPlace | null => BY_ID.get(id) ?? null;

const isKnown = (place: Place): boolean =>
  LEVELS.every((level) => find(place[`${level}_id`])?.level === level);

/** The place of the last household, when the list still holds it. */
export async function remembered(records: {
  lastPlace(): Promise<Place | null>;
}): Promise<Place | null> {
  const last = await records.lastPlace();
  return last !== null && isKnown(last) ? last : null;
}
