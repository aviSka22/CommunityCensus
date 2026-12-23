/** @jest-environment node */
import { performance } from 'node:perf_hooks';
import { DatabaseSync } from 'node:sqlite';

import type { Language } from '@/i18n';
import { typedWordKeys, wordKeys } from '@/services/text/word-keys';
import { PhoneFolder } from '@/storage/node/phone';
import type { Value } from '@/storage/ports';

import { searchIn } from './search';
import { appList, carriedList, listIn, startPlaces, type PlaceSent } from './testing';
import type { Found, Level, PlaceRow } from './types';

/** The list of 30,000 places that the app of this checkout carries. */
const list = listIn(appList());
const places = startPlaces(new PhoneFolder(), appList());

const named = (level: string, name: string): PlaceSent => {
  const [place, ...others] = list.places.filter(
    (one) => one.level === level && one.name_en === name,
  );
  if (place === undefined || others.length > 0) throw new Error(`Not one ${level} ${name}.`);
  return place;
};
/** The taluk with the most villages and wards. */
const SAVADATTI = named('taluk', 'Savadatti').id;

const englishOf = ({ places: rows }: Found) => rows.map(({ names }) => names.en);
const find = async (typed: string, level: Level, within?: string, language: Language = 'en') =>
  englishOf(await places.search(typed, { level, language, ...(within && { within }) }));

/** Each offered place with everything that it can be found by, looked at one by one. */
const offered = (() => {
  const others = new Map<string, string[]>();
  for (const { area_id, alias } of list.aliases) {
    others.set(area_id, [...(others.get(area_id) ?? []), alias]);
  }
  return list.places
    .filter(({ status }) => status === 'active')
    .map((place) => {
      const names = [place.name_kn, place.name_en].map(wordKeys);
      const words = [...names.flat(), ...(others.get(place.id) ?? []).flatMap(wordKeys)];
      return { place, words, begins: names.map(([first = '']) => first) };
    });
})();
const inOrder = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

type Offered = (typeof offered)[number];
const inside = new Map<string | null, readonly Offered[]>([[null, offered]]);
function offeredIn(within: string | null): readonly Offered[] {
  const known = inside.get(within);
  if (known !== undefined) return known;
  const found = offered.filter(({ place: { district_id, taluk_id, hobli_id } }) =>
    [district_id, taluk_id, hobli_id].includes(within),
  );
  inside.set(within, found);
  return found;
}

/** What a search has to find, by its rule alone: all of it, in its order. */
function byHand(typed: string, level: Level, within: string | null, language: Language) {
  const keys = typedWordKeys(typed);
  const levels = level === 'village' ? ['village', 'ward'] : [level];
  return offeredIn(within)
    .filter(
      ({ place, words }) =>
        levels.includes(place.level) &&
        keys.every((key) => words.some((word) => word.startsWith(key))),
    )
    .map(({ place, begins }) => ({
      name: place[`name_${language}`],
      isLater: !begins.some((one) => one.startsWith(keys[0] ?? '')),
    }))
    .sort(
      (a, b) =>
        Number(a.isLater) - Number(b.isLater) ||
        inOrder(a.name.toLowerCase(), b.name.toLowerCase()),
    )
    .map(({ name }) => name);
}

describe('a village', () => {
  it('is found in either script, whatever the language of the app', async () => {
    for (const language of ['kn', 'en'] as const) {
      expect(await find('tenginab', 'village', SAVADATTI, language)).toContain('Tenginabailu');
      expect(await find('ತೆಂಗಿನಬ', 'village', SAVADATTI, language)).toContain('Tenginabailu');
      expect(await find('TENGINAB', 'village', SAVADATTI, language)).toContain('Tenginabailu');
    }
  });

  it('is found by any word of its name, and by the number of a ward in either digits', async () => {
    expect(await find('bevin', 'village', SAVADATTI)).toContain('Ward 3 Bevinavadi');
    expect(await find('ward 3 bevinav', 'village', SAVADATTI)).toEqual(['Ward 3 Bevinavadi']);
    expect(await find('bevinav 3', 'village', SAVADATTI)).toEqual(['Ward 3 Bevinavadi']);
    expect(await find('ವಾರ್ಡ್ ೩ ಬೇವಿನವಾ', 'village', SAVADATTI)).toEqual(['Ward 3 Bevinavadi']);
    // Every typed word has to begin one.
    expect(await find('ward 3 xyz', 'village', SAVADATTI)).toEqual([]);
    // A word is found by its beginning, not by its middle.
    expect(await find('vinavadi', 'village', SAVADATTI)).toEqual([]);
  });

  it('is found with and without the joiner that a keyboard leaves out', async () => {
    const [withJoiner, without] = ['ರಾಜ್\u200Cಕೆರೆ', 'ರಾಜ್ಕೆರೆ'];
    expect(await find(withJoiner, 'village', SAVADATTI)).toContain('Rajkere');
    expect(await find(without, 'village', SAVADATTI)).toContain('Rajkere');
  });

  it('is what the rule finds, among all of them, whatever is typed', async () => {
    const taluks = ['Savadatti', 'Mysuru', 'Gundlupet'].map((name) => named('taluk', name).id);
    const typed = offered
      .filter(({ place }) => place.taluk_id !== null && taluks.includes(place.taluk_id))
      .filter((_one, at) => at % 5 === 0)
      .flatMap(({ place: { name_en, name_kn, taluk_id } }, at) => {
        const words = name_en.split(' ');
        const length = 1 + (at % 5);
        return [
          { text: name_en.slice(0, length), taluk_id },
          { text: name_kn.slice(0, length), taluk_id },
          { text: `${(words.at(-1) ?? '').slice(0, 3)} ${(words[0] ?? '').slice(0, 2)}`, taluk_id },
        ];
      });
    expect(typed.length).toBeGreaterThan(200);
    for (const { text, taluk_id: within } of typed) {
      for (const language of ['kn', 'en'] as const) {
        const right = byHand(text, 'village', within, language);
        const found = await places.search(text, {
          level: 'village',
          within: within ?? '',
          language,
        });
        expect(found.places.map(({ names }) => names[language])).toEqual(right.slice(0, 50));
        expect(found.isCut).toBe(right.length > 50);
      }
    }
  });

  it('stands with all the others of its taluk or hobli where nothing is typed', async () => {
    const inTaluk = await places.search(' - ', {
      level: 'village',
      within: SAVADATTI,
      language: 'kn',
    });
    expect(inTaluk.places).toHaveLength(235);
    expect(inTaluk.isCut).toBe(false);
    expect(inTaluk.places.map(({ names }) => names.kn)).toEqual(
      byHand('', 'village', SAVADATTI, 'kn'),
    );
    const { hobli } = inTaluk.places[0] as PlaceRow;
    const inHobli = await find('', 'village', hobli?.id);
    expect(inHobli).toEqual(byHand('', 'village', hobli?.id ?? null, 'en'));
    expect(inHobli.length).toBeGreaterThan(10);
    expect(inHobli.length).toBeLessThan(235);
    // It is found in its hobli too, and not in the next one.
    const [first = ''] = inHobli;
    expect(await find(first, 'village', hobli?.id)).toContain(first);
    const other = inTaluk.places.find((one) => one.hobli?.id !== hobli?.id);
    expect(await find(first, 'village', other?.hobli?.id)).toEqual(
      byHand(first, 'village', other?.hobli?.id ?? null, 'en'),
    );
  });

  it('is not looked for in a place that the list does not hold', async () => {
    expect(await find('', 'village', '22222222-0000-4000-8000-000000000001')).toEqual([]);
    expect(await find('', 'village', 'no ID')).toEqual([]);
  });
});

describe('a district and a taluk', () => {
  it.each([
    ['Bengaluru Rural', 'Bengaluru North'],
    ['bengaluru rur', 'Bengaluru North'],
    ['ಬೆಂಗಳೂರು ಗ್ರಾಮಾಂತರ', 'Bengaluru North'],
    ['Ramanagara', 'Bengaluru South'],
    ['ರಾಮನಗರ', 'Bengaluru South'],
    ['bellary', 'Ballari'],
    ['D.K.', 'Dakshina Kannada'],
  ])('by the name %s it had before, or a short one: the district %s', async (typed, name) => {
    expect(await find(typed, 'district')).toEqual([name]);
  });

  it.each([
    ['KR Nagar', 'Krishnarajanagara'],
    ['kr pet', 'Krishnarajpet'],
    ['ಕೆಆರ್ ನಗರ', 'Krishnarajanagara'],
    ['kote', 'Heggadadevanakote (H.D. Kote)'],
  ])('by %s: the taluk %s', async (typed, name) => {
    expect(await find(typed, 'taluk')).toContain(name);
  });

  it('with one name are two places, and each says what it lies in', async () => {
    const [district] = (
      await places.search('Bengaluru North', { level: 'district', language: 'en' })
    ).places;
    const taluks = (await places.search('Bengaluru North', { level: 'taluk', language: 'en' }))
      .places;
    const [taluk] = taluks;
    expect(taluks).toHaveLength(1);
    expect(district).toMatchObject({ level: 'district', district: null, taluk: null });
    expect(taluk).toMatchObject({
      level: 'taluk',
      district: { names: { en: 'Bengaluru Urban', kn: 'ಬೆಂಗಳೂರು ನಗರ' } },
      taluk: null,
    });
    expect(district?.names).toEqual(taluk?.names);
    expect(district?.id).not.toBe(taluk?.id);
  });

  it('stand in their list whole: 31 districts, 240 taluks, and those of one district', async () => {
    expect(await find('', 'district')).toHaveLength(31);
    expect(await find('', 'taluk')).toHaveLength(240);
    const mysuru = named('district', 'Mysuru').id;
    expect(await find('', 'taluk', mysuru)).toEqual(byHand('', 'taluk', mysuru, 'en'));
    expect(await find('nan', 'taluk', mysuru)).toEqual(['Nanjangud']);
    expect(await find('nan', 'taluk', named('district', 'Ballari').id)).toEqual([]);
    expect(await find('', 'hobli', SAVADATTI)).toEqual(byHand('', 'hobli', SAVADATTI, 'en'));
    expect(await find('', 'hobli', mysuru)).toEqual(byHand('', 'hobli', mysuru, 'en'));
  });

  it('stand in the order of their names, whichever way these are written', async () => {
    const written = carriedList(`UPDATE place SET name_en = lower(name_en) WHERE level = 'taluk'
      AND name_en = 'Mysuru'`);
    const others = startPlaces(new PhoneFolder(), written);
    const found = await others.search('', { level: 'taluk', language: 'en' });
    expect(englishOf(found)).toEqual(['Bengaluru North', 'mysuru', 'Nanjangud']);
  });

  it('is what the rule finds in the whole list too, of which nobody gets more than 50', async () => {
    let cut = 0;
    for (const level of ['district', 'taluk', 'hobli', 'village'] as const) {
      for (const typed of ['ha', 'ಹ', 'bel', 'sam', 'north', 'ಉ', 'ward 1']) {
        const right = byHand(typed, level, null, 'en');
        const found = await places.search(typed, { level, language: 'en' });
        expect(englishOf(found)).toEqual(right.slice(0, 50));
        expect(found.isCut).toBe(right.length > 50);
        if (found.isCut) cut += 1;
      }
    }
    expect(cut).toBeGreaterThan(5);
  });
});

describe('what a household was given', () => {
  const [village] = list.places.filter(
    ({ taluk_id, level }) => taluk_id === SAVADATTI && level === 'village',
  );
  const idsOf = ({ id, hobli_id, taluk_id, district_id }: PlaceSent) => ({
    ...{ village_id: id, hobli_id: hobli_id ?? '' },
    ...{ taluk_id: taluk_id ?? '', district_id: district_id ?? '' },
  });

  it('is known by its ID, with the names of what it lies in', async () => {
    if (village === undefined) throw new Error('There is no village.');
    expect(await places.get(village.id)).toEqual({
      ...{ id: village.id, level: 'village', isRetired: false },
      names: { kn: village.name_kn, en: village.name_en },
      ...{ hobli: expect.objectContaining({ id: village.hobli_id }) as unknown },
      ...{ taluk: { id: SAVADATTI, names: { en: 'Savadatti', kn: 'ಸವದತ್ತಿ' } } },
      ...{
        district: expect.objectContaining({ names: { en: 'Belagavi', kn: 'ಬೆಳಗಾವಿ' } }) as unknown,
      },
    });
    expect(await places.get(village.id.toUpperCase())).not.toBeNull();
    expect(await places.get('22222222-0000-4000-8000-000000000001')).toBeNull();
    expect(await places.get('')).toBeNull();
  });

  it('is offered again, or as much of it as there still is', async () => {
    if (village === undefined) throw new Error('There is no village.');
    const place = idsOf(village);
    expect((await places.stillOffered(place))?.id).toBe(village.id);
    const gone = '22222222-0000-4000-8000-000000000001';
    expect(await places.stillOffered({ ...place, village_id: gone })).toMatchObject({
      ...{ id: village.hobli_id, level: 'hobli', taluk: { id: SAVADATTI } },
    });
    expect(await places.stillOffered({ ...place, village_id: gone, hobli_id: gone })).toMatchObject(
      {
        ...{ id: SAVADATTI, level: 'taluk' },
      },
    );
    expect(
      await places.stillOffered({ ...place, village_id: gone, hobli_id: gone, taluk_id: gone }),
    ).toMatchObject({ id: village.district_id, level: 'district' });
  });

  it('has its name, and is not offered, where it was made up before there was a list', async () => {
    // The places of S07, which the made-up list has as retired ones.
    const retired = list.places.filter(
      ({ status, level }) => status === 'retired' && level === 'village',
    );
    expect(retired).toHaveLength(12);
    for (const one of retired) {
      expect(await places.get(one.id)).toMatchObject({
        names: { en: one.name_en },
        isRetired: true,
      });
      expect(await places.stillOffered(idsOf(one))).toBeNull();
      expect(await find(one.name_en, 'village')).not.toContain(one.name_en);
    }
  });
});

describe('how the list is read', () => {
  const database = new DatabaseSync(appList(), { readOnly: true });
  const plans: string[] = [];
  const from = {
    all: <Row extends object>(statement: string, ...values: Value[]) => {
      const plan = database.prepare(`EXPLAIN QUERY PLAN ${statement}`).all(...values);
      plans.push(...plan.map(({ detail }) => String(detail)));
      return Promise.resolve(database.prepare(statement).all(...values) as Row[]);
    },
  };
  afterAll(() => database.close());

  it('goes along an index for every search, and never through the whole of a table', async () => {
    const hobli = list.places.find(
      ({ level, taluk_id }) => level === 'hobli' && taluk_id === SAVADATTI,
    );
    const district = named('district', 'Mysuru').id;
    const asked: readonly [string, Level, string | undefined, string][] = [
      ['ka', 'village', SAVADATTI, 'level=? AND taluk_row=? AND word_key>? AND word_key<?'],
      ['ka ha', 'village', SAVADATTI, 'level=? AND taluk_row=? AND word_key>? AND word_key<?'],
      ['ka', 'village', hobli?.id, 'level=? AND taluk_row=? AND word_key>? AND word_key<?'],
      ['', 'hobli', SAVADATTI, 'level=? AND taluk_row=? AND word_key>? AND word_key<?'],
      ['ka', 'village', undefined, 'level=? AND word_key>? AND word_key<?'],
      ['ka', 'taluk', district, 'level=? AND word_key>? AND word_key<?'],
      ['', 'district', undefined, 'level=? AND word_key>? AND word_key<?'],
    ];
    for (const [typed, level, within, index] of asked) {
      plans.length = 0;
      await searchIn(from, typed, { level, language: 'kn', ...(within && { within }) });
      const words = plans.filter((line) => line.includes('place_word'));
      expect(words.length).toBeGreaterThan(0);
      for (const line of words) {
        expect(line).toMatch(/^SEARCH place_word USING (PRIMARY KEY|(COVERING )?INDEX \w+) /);
        expect(line).toContain(`(${index})`);
      }
      // `fits` is what the words have found.
      expect(plans.filter((line) => line.startsWith('SCAN'))).toEqual(['SCAN fits']);
    }
  });

  it('finds a village in its taluk in under 50 ms (median of 100)', async () => {
    const inTaluk = offered.filter(
      ({ place }) => place.taluk_id === SAVADATTI && place.level !== 'hobli',
    );
    const typed = Array.from({ length: 100 }, (_, at) => {
      const place = inTaluk[(at * 7) % inTaluk.length]?.place;
      return (at % 2 === 0 ? place?.name_en : place?.name_kn)?.slice(0, 1 + (at % 4)) ?? '';
    });
    const median = async (within: { within?: string }) => {
      const taken: number[] = [];
      for (const text of typed) {
        const start = performance.now();
        await places.search(text, { level: 'village', language: 'kn', ...within });
        taken.push(performance.now() - start);
      }
      taken.sort((a, b) => a - b);
      return ((taken[49] ?? Infinity) + (taken[50] ?? Infinity)) / 2;
    };
    const [taluk, state] = [await median({ within: SAVADATTI }), await median({})];
    // The measured values are in the output, so that a slow creep shows before the limit is met.
    process.stdout.write(
      `a village of ${list.places.length} places: median ${taluk.toFixed(2)} ms of 100 in its taluk, ` +
        `${state.toFixed(2)} ms in the whole state\n`,
    );
    expect(taluk).toBeLessThan(50);
    expect(state).toBeLessThan(50);
  });
});
