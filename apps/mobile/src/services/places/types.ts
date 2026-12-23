import type { Language } from '@/i18n';
import type { Place } from '@/services/record-store/types';

/**
 * The rows of the Place page, from the widest to the narrowest. The last one names the place of a
 * household, and the wards of a town stand in it among the villages.
 */
export const LEVELS = ['district', 'taluk', 'hobli', 'village'] as const;
export type Level = (typeof LEVELS)[number];

export interface Named {
  readonly id: string;
  readonly names: Readonly<Record<Language, string>>;
}

/**
 * A place of the list, and what it lies in. Outside this service a place is known by its ID alone:
 * the numbers of the rows are another in every file (PA-49).
 */
export interface PlaceRow extends Named {
  readonly level: 'state' | Level | 'ward';
  /** Null where it lies in none, or is one. So are the next two. */
  readonly district: Named | null;
  readonly taluk: Named | null;
  readonly hobli: Named | null;
  /** It, or what it lies in, is not offered any more. Its name stays, for the records that hold it. */
  readonly isRetired: boolean;
}

export interface Where {
  readonly level: Level;
  /** Only what lies in this place. The whole list where it is left out. */
  readonly within?: string;
  /** Whose names decide the order. */
  readonly language: Language;
}

export interface Found {
  readonly places: readonly PlaceRow[];
  /** More places fit what was typed than are given here. */
  readonly isCut: boolean;
}

/**
 * The list of places on this phone. Each of these opens it, and fails where it cannot be opened;
 * the next one tries again.
 */
export interface Places {
  /** One that is retired too. Null where the list does not know this ID. */
  get(id: string): Promise<PlaceRow | null>;
  /**
   * The narrowest place of a household that is still offered: its village, or else the hobli, the
   * taluk or the district that it lay in.
   */
  stillOffered(place: Place): Promise<PlaceRow | null>;
  /**
   * The offered places of which a name, in either language, or an alias has a word for each typed
   * one that begins with it. Those that begin with the text come first, and there are 50 at most.
   * Where nothing is typed, all of them.
   */
  search(typed: string, where: Where): Promise<Found>;
  about(): Promise<{ readonly listId: string; readonly version: number; readonly count: number }>;
}

/** Where the pickers of the Place page find what they offer. */
export interface PlaceLists extends Pick<Places, 'search'> {
  /** What this member chose before in a taluk and is still offered, the last one first: up to five. */
  recent(talukId: string): Promise<readonly PlaceRow[]>;
}

/** The villages that a member has chosen, in their own file. A help, so none of this ever fails. */
export interface RecentPlaces {
  /** The IDs of the last ones in this taluk, the last one first. */
  inTaluk(talukId: string): Promise<readonly string[]>;
  /** After Save. */
  note(place: Place): Promise<void>;
}
