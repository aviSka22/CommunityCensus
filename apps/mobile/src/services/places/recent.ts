import type { OpenMember } from '@/storage/member-files';
import type { Clock } from '@/storage/ports';

import type { PlaceLists, PlaceRow, Places, RecentPlaces } from './types';

/** The first structure with a table for them. */
const STRUCTURE = 5;

/** Where no file is open, or where it has no table for them. */
export const NO_RECENT_PLACES: RecentPlaces = {
  inTaluk: () => Promise.resolve([]),
  note: () => Promise.resolve(),
};

/** From the member's own file. Whatever goes wrong with it costs them a search and nothing else. */
export function openRecentPlaces(
  { database, structure }: Pick<OpenMember, 'database' | 'structure'>,
  clock: Clock,
): RecentPlaces {
  if (structure < STRUCTURE) return NO_RECENT_PLACES;
  return {
    async inTaluk(talukId) {
      const rows = await database
        .all<{ area_id: string }>(
          'SELECT area_id FROM place_recent WHERE taluk_id = ? ORDER BY used_at DESC, rowid DESC',
          talukId,
        )
        .catch(() => []);
      return rows.map(({ area_id: id }) => id);
    },
    async note({ village_id: village, taluk_id: taluk }) {
      const usedAt = `${clock.now().toISOString().slice(0, 19)}Z`;
      await database
        .write((transaction) =>
          transaction.run(
            `INSERT INTO place_recent (area_id, taluk_id, used_at) VALUES (?, ?, ?)
             ON CONFLICT (area_id) DO UPDATE SET taluk_id = excluded.taluk_id,
               used_at = excluded.used_at`,
            village,
            taluk,
            usedAt,
          ),
        )
        .catch(() => undefined);
    },
  };
}

/** Of what was chosen before. */
const MOST_RECENT = 5;

/** What the pickers offer: the list of this phone, and what its member chose from it before. */
export function createPlaceLists(
  places: Pick<Places, 'search' | 'get'>,
  recentPlaces: () => RecentPlaces,
): PlaceLists {
  return {
    search: (typed, where) => places.search(typed, where),
    async recent(talukId) {
      const offered: PlaceRow[] = [];
      for (const id of await recentPlaces().inTaluk(talukId)) {
        const place = await places.get(id);
        if (place !== null && !place.isRetired) offered.push(place);
        if (offered.length === MOST_RECENT) break;
      }
      return offered;
    },
  };
}
