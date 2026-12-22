/** @jest-environment node */
import type { Place } from '@/services/record-store/types';

import { find, LEVELS, list, remembered, type Level, type NamedPlace } from '.';

const inside = (level: Level, parents: readonly (string | null)[]): NamedPlace[] =>
  parents.flatMap((parent) => list(level, parent));
const [first] = list('district', null);
if (first === undefined) throw new Error('There is no district.');

describe('the fixed list', () => {
  it('leads from 2 districts over 4 taluks and 4 hoblis to 12 villages, each its own', () => {
    let parents: (string | null)[] = [null];
    const found = LEVELS.map((level) => {
      const places = inside(level, parents);
      parents = places.map(({ id }) => id);
      return places;
    });
    expect(found.map((places) => places.length)).toEqual([2, 4, 4, 12]);
    const all = found.flat();
    expect(new Set(all.map(({ id }) => id)).size).toBe(all.length);
    // Every name says that it is made up.
    for (const { names } of all) {
      expect(names.en).toMatch(/^Sample /);
      expect(names.kn).toMatch(/^ಮಾದರಿ /);
      expect(names.kn.normalize('NFC')).toBe(names.kn);
    }
  });
});

describe('the place of the last household', () => {
  const placeAt = (district: string): Place => {
    const [taluk] = list('taluk', district);
    const [hobli] = list('hobli', taluk?.id ?? '');
    const [village] = list('village', hobli?.id ?? '');
    return {
      district_id: district,
      taluk_id: taluk?.id ?? '',
      hobli_id: hobli?.id ?? '',
      village_id: village?.id ?? '',
    };
  };
  const last = (place: Place | null) => remembered({ lastPlace: () => Promise.resolve(place) });

  it('is given while the list holds it, and not after', async () => {
    const place = placeAt(first.id);
    expect(find(place.village_id)?.names.en).toBe('Sample village 1');
    expect(await last(place)).toBe(place);
    expect(await last(null)).toBeNull();
    expect(await last({ ...place, village_id: 'gone' })).toBeNull();
    expect(await last({ ...place, village_id: place.hobli_id })).toBeNull();
  });
});
