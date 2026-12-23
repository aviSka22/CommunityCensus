/** @jest-environment node */
import { statSync } from 'node:fs';

import type { Place } from '@/services/record-store/types';
import { wordKeys } from '@/services/text/word-keys';
import { failing, Killed, PhoneFolder } from '@/storage/node/phone';

import {
  appList,
  carriedList,
  FakePlaces,
  listIn,
  startPlaces,
  updateFrom,
  type AliasSent,
  type PlaceSent,
} from './testing';
import type { HeldPlaces } from './store';
import type { PlacesPage } from './update';

const APP = carriedList();
const COPY = 'places.db';
const heldOn = (phone: PhoneFolder) => listIn(phone.path(COPY));

/** Made-up IDs, in the order of their numbers. */
const id = (number: number) => `22222222-0000-4000-8000-${String(number).padStart(12, '0')}`;

/** A phone whose copy of the list is there, and the server that has the same one. */
async function setUp() {
  const phone = new PhoneFolder();
  const places = startPlaces(phone, APP);
  await places.about();
  return { phone, places, server: new FakePlaces(APP) };
}

const mysuru = listIn(APP).places.find(
  ({ level, name_en }) => level === 'taluk' && name_en === 'Mysuru',
)?.id;
/** The villages of the taluk Mysuru that a text finds. */
const villages = async (places: HeldPlaces, typed: string) => {
  const found = await places.search(typed, { level: 'village', within: mysuru, language: 'en' });
  return found.places.map(({ names }) => names.en);
};

/** What a place lies in, for one that lies in another. */
const inside = (area: PlaceSent) => {
  const { level, district_id, taluk_id, hobli_id } = area;
  const above = { district_id, taluk_id, hobli_id, [`${level}_id`]: area.id };
  return { ...above, parent_id: area.id };
};
const villageIn = (hobli: PlaceSent, number: number, en: string, kn: string): PlaceSent => ({
  ...{ id: id(number), level: 'village', name_en: en, name_kn: kn },
  ...{ status: 'active', changed_in: 0, ...inside(hobli) },
});

/** By the rule of `tools/load-places/bundle.py`, from the names alone and without the update. */
function wordsBy({ places, aliases }: ReturnType<typeof listIn>) {
  return places.flatMap((place) => {
    if (place.status !== 'active') return [];
    const others = aliases.filter(({ area_id }) => area_id === place.id).map(({ alias }) => alias);
    return [[place.name_kn, place.name_en], others].flatMap((texts, from_alias) => {
      const keys = texts.map(wordKeys);
      return [...new Set(keys.flat())].sort().map((word_key) => ({
        ...{ id: place.id, level: place.level, taluk_id: place.taluk_id },
        ...{ district_id: place.district_id, word_key, from_alias },
        first_word: keys.some(([first]) => first === word_key) ? 1 : 0,
      }));
    });
  });
}

/** The list on the phone says what the server says, and every word leads to its place. */
function expectInStep(phone: PhoneFolder, server: FakePlaces): void {
  const held = heldOn(phone);
  const told = server.page(server.listId, 0, null) as PlacesPage;
  const byId = <Row extends { id: string }>(rows: readonly Row[]) =>
    [...rows].sort((a, b) => (a.id < b.id ? -1 : 1));
  expect(held.version).toBe(server.version);
  expect(held.places).toEqual(byId(told.areas));
  expect(held.aliases).toEqual(
    byId(told.aliases)
      .filter(({ status }) => status === 'active')
      .map(({ id: one, area_id, alias }) => ({ id: one, area_id, alias })),
  );
  expect(held.words).toEqual(wordsBy(held));
  expect(held.aside).toBe(0);
}

it("finds the words of the app's own list by the same rule", () => {
  expect(listIn(APP).words).toEqual(wordsBy(listIn(APP)));
});

/** One village added, one renamed and one retired, as `tools/synthetic/places --next` does. */
function loadThree(server: FakePlaces) {
  const [renamed, retired] = [server.named('Bellipura'), server.named('Kogilekoppa')];
  const added = villageIn(server.named('Sample Parijata'), 1, 'Navilukatte', 'ನವಿಲುಕಟ್ಟೆ');
  server.load([
    added,
    { id: renamed.id, name_en: 'Muttinapura', name_kn: 'ಮುತ್ತಿನಪುರ' },
    { id: retired.id, status: 'retired' },
  ]);
  return { added, renamed, retired };
}

describe('the next version of the list', () => {
  it('brings a village that is new, one that was renamed and one that was retired', async () => {
    const { phone, places, server } = await setUp();
    const { added, renamed, retired } = loadThree(server);
    await updateFrom(server, places);
    expectInStep(phone, server);

    expect(await villages(places, 'navilu')).toEqual(['Navilukatte']);
    expect(await villages(places, 'ನವಿಲು')).toEqual(['Navilukatte']);
    expect(await villages(places, 'mutt')).toEqual(['Muttinapura']);
    expect(await villages(places, 'belli')).toEqual([]);
    expect(await villages(places, 'kogilek')).toEqual([]);
    // A record that was made before still has the name of its place.
    expect(await places.get(retired.id)).toMatchObject({
      names: { en: 'Kogilekoppa', kn: 'ಕೋಗಿಲೆಕೊಪ್ಪ' },
      hobli: { names: { en: 'Sample Parijata' } },
      taluk: { names: { en: 'Mysuru' } },
      isRetired: true,
    });
    expect((await places.get(renamed.id))?.names.en).toBe('Muttinapura');
    expect((await places.get(added.id))?.district?.names.kn).toBe('ಮೈಸೂರು');
  });

  it('leaves no log beside the list as large as the change was', async () => {
    const { phone, places, server } = await setUp();
    loadThree(server);
    await updateFrom(server, places);
    // Whoever searches keeps the file open, and so the log stays, with nothing in it.
    expect(statSync(phone.path(`${COPY}-wal`)).size).toBe(0);
  });

  it('leaves no such log where the change did not work either: it would hold the last room of a full phone', async () => {
    const { phone, places, server } = await setUp();
    // More than SQLite keeps in memory until the end, so a part of it is in the log before.
    const long = 'a'.repeat(500_000);
    const hobli = server.named('Sample Parijata');
    server.load([1, 2, 3, 4, 5, 6].map((number) => villageIn(hobli, number, long, 'ಹೊಸ')));
    const logSize = () => statSync(phone.path(`${COPY}-wal`)).size;
    let most = 0;
    phone.fault = (step) => {
      most = Math.max(most, logSize());
      failing(/COMMIT/, 13)(step);
    };
    await expect(updateFrom(server, places)).rejects.toThrow('full');
    expect(most).toBeGreaterThan(1e6);
    expect(logSize()).toBe(0);
  });

  it('brings a retired place back', async () => {
    const { phone, places, server } = await setUp();
    const { retired } = loadThree(server);
    await updateFrom(server, places);
    server.load([{ id: retired.id, status: 'active' }]);
    await updateFrom(server, places);
    expectInStep(phone, server);
  });

  it('offers nothing that lies in a retired hobli, and all of it again with the hobli', async () => {
    const { phone, places, server } = await setUp();
    const [hobli, village] = [server.named('Sample Parijata'), server.named('Kogilekoppa')];
    const before = await villages(places, '');
    const ofHobli = listIn(APP).places.filter(({ hobli_id }) => hobli_id === hobli.id);
    server.load([{ id: hobli.id, status: 'retired' }]);
    await updateFrom(server, places);
    expectInStep(phone, server);

    expect(ofHobli).toHaveLength(6);
    expect(await villages(places, '')).toEqual(
      before.filter((name) => !ofHobli.some(({ name_en }) => name_en === name)),
    );
    expect(await villages(places, 'kogilek')).toEqual([]);
    const where = { level: 'village', within: hobli.id, language: 'en' } as const;
    expect((await places.search('', where)).places).toEqual([]);
    // For the household that was begun there: its village is not offered, and its taluk still is.
    expect(await places.get(village.id)).toMatchObject({ level: 'village', isRetired: true });
    const { taluk_id, district_id } = village;
    const itsPlace = { village_id: village.id, hobli_id: hobli.id, taluk_id, district_id } as Place;
    expect(await places.stillOffered(itsPlace)).toMatchObject({ level: 'taluk', id: taluk_id });

    server.load([{ id: hobli.id, status: 'active' }]);
    await updateFrom(server, places);
    expect(await villages(places, '')).toEqual(before);
    expect(await places.stillOffered(itsPlace)).toMatchObject({ id: village.id, isRetired: false });
  });

  it('changes the other names of a place, and finds it by those that are left', async () => {
    const { phone, places, server } = await setUp();
    const urban = server.named('Bengaluru Urban');
    const alias = (number: number, name: string): AliasSent => ({
      ...{ id: id(number), area_id: urban.id, alias: name, status: 'active', changed_in: 0 },
    });
    const search = async (typed: string) =>
      (await places.search(typed, { level: 'district', language: 'en' })).places.map(
        ({ names }) => names.en,
      );
    // Each of the last two begins with the last word of the other one.
    const names = ['Old Capital', 'Garden City', 'Kote Pete', 'Pete Kote'];
    const aliases = names.map((name, at) => alias(at + 1, name));
    server.load([], aliases);
    await updateFrom(server, places);
    expectInStep(phone, server);
    expect(await search('capital')).toEqual(['Bengaluru Urban']);

    server.load([], [{ id: id(1), status: 'retired' }]);
    await updateFrom(server, places);
    expectInStep(phone, server);
    expect(await search('capital')).toEqual([]);
    expect(await search('gard')).toEqual(['Bengaluru Urban']);
  });

  it('takes a place that comes before the one it lies in, a whole new taluk of them', async () => {
    const { phone, places, server } = await setUp();
    const taluk: PlaceSent = {
      ...{ id: id(9), level: 'taluk', name_en: 'New Taluk', name_kn: 'ಹೊಸ ತಾಲ್ಲೂಕು' },
      ...{ status: 'active', changed_in: 0, hobli_id: null, taluk_id: null },
      ...{ parent_id: server.named('Bengaluru Urban').id },
      ...{ district_id: server.named('Bengaluru Urban').id },
    };
    const hobli: PlaceSent = {
      ...{ ...taluk, id: id(8), level: 'hobli', name_en: 'New Hobli', name_kn: 'ಹೊಸ ಹೋಬಳಿ' },
      ...{ parent_id: taluk.id, taluk_id: taluk.id },
    };
    const ward: PlaceSent = { ...villageIn(hobli, 4, 'Ward 4', 'ವಾರ್ಡ್ 4'), level: 'ward' };
    // The IDs decide the order: the villages first, one to a page, and the taluk last.
    server.load([
      ...[1, 2, 3].map((number) => villageIn(hobli, number, `Hosur ${number}`, `ಹೊಸೂರು ${number}`)),
      ...[ward, hobli, taluk],
    ]);
    server.pageSize = 1;
    await updateFrom(server, places);
    server.pageSize = 500;
    expectInStep(phone, server);
    expect(
      (await places.search('2', { level: 'village', within: taluk.id, language: 'en' })).places,
    ).toMatchObject([{ hobli: { id: hobli.id }, taluk: { names: { en: 'New Taluk' } } }]);
  });

  it('counts the later of two rows with one ID, on one page and on two', async () => {
    const { phone, places, server } = await setUp();
    const { id: village } = server.named('Bellipura');
    const load = (name: string) =>
      server.load(
        [{ id: village, name_en: name }],
        [{ id: id(1), area_id: village, alias: `Or ${name}` }],
      );
    load('First name');
    const update = await places.beginUpdate();
    const first = server.page('synthetic-1', update.version, null) as PlacesPage;
    await update.apply({ ...first, has_more: true });
    // Loaded between two pages.
    load('Second name');
    load('Third name');
    const next = server.page('synthetic-1', update.version, first.next_after) as PlacesPage;
    const [[place], [alias]] = [next.areas, next.aliases];
    if (place === undefined || alias === undefined) throw new Error('Both rows are sent.');
    await update.apply({
      ...next,
      areas: [{ ...place, name_en: 'Second name' }, place],
      aliases: [{ ...alias, alias: 'Or Second name' }, alias],
    });
    expectInStep(phone, server);
    expect((await places.get(village))?.names.en).toBe('Third name');
    expect(heldOn(phone).aliases).toContainEqual(
      expect.objectContaining({ id: id(1), alias: 'Or Third name' }),
    );
  });

  it('is searched for 50 places at most, and says so from the 51st on', async () => {
    const { places, server } = await setUp();
    const hobli = server.named('Sample Parijata');
    const add = async (...numbers: readonly number[]) => {
      server.load(
        numbers.map((number) => villageIn(hobli, number, `New ${number}`, `ಹೊಸ ${number}`)),
      );
      await updateFrom(server, places);
      return places.search('new', { level: 'village', within: mysuru, language: 'en' });
    };
    const fifty = await add(...Array.from({ length: 50 }, (_, at) => at + 1));
    expect({ count: fifty.places.length, isCut: fifty.isCut }).toEqual({ count: 50, isCut: false });
    const more = await add(51);
    expect({ count: more.places.length, isCut: more.isCut }).toEqual({ count: 50, isCut: true });
  });

  it('writes nothing where the server has nothing new', async () => {
    const { phone, places, server } = await setUp();
    const steps: string[] = [];
    phone.fault = (step) => void steps.push(step);
    await updateFrom(server, places);
    expect(steps.filter((step) => !/^places\.db: SELECT/.test(step))).toEqual([]);
    // A version in which no place of a phone changed is a version too.
    server.load([]);
    await updateFrom(server, places);
    expectInStep(phone, server);
  });
});

describe('until the last page is here', () => {
  it('the list is the one before, and what stands beside it is dropped at the next try', async () => {
    const { phone, places, server } = await setUp();
    loadThree(server);
    server.pageSize = 2;
    const before = heldOn(phone);
    const cut = await places.beginUpdate();
    await cut.apply(server.page('synthetic-1', 1, null) as PlacesPage);
    expect(heldOn(phone)).toEqual({ ...before, aside: 2 });
    expect(await villages(places, 'belli')).toEqual(['Bellipura']);

    // The app is started again, and meanwhile the server has taken all of it back.
    const later = startPlaces(phone, APP);
    server.load([
      { id: id(1), status: 'retired' },
      { id: server.named('Muttinapura').id, name_en: 'Bellipura', name_kn: 'ಬೆಳ್ಳಿಪುರ' },
      { id: server.named('Kogilekoppa').id, status: 'active' },
    ]);
    server.pageSize = 500;
    await updateFrom(server, later);
    expectInStep(phone, server);
    expect(await villages(later, 'belli')).toEqual(['Bellipura']);
  });

  it('nobody takes over the pages of a try before, where the next one finds nothing new', async () => {
    const { phone, places, server } = await setUp();
    loadThree(server);
    server.pageSize = 2;
    const cut = await places.beginUpdate();
    await cut.apply(server.page('synthetic-1', 1, null) as PlacesPage);
    const before = heldOn(phone);
    const next = await startPlaces(phone, APP).beginUpdate();
    const nothing = { list_id: 'synthetic-1', next_after: null, areas: [], aliases: [] };
    await next.apply({ ...nothing, version: 5, has_more: false });
    expect(heldOn(phone)).toEqual({ ...before, version: 5, aside: 0 });
  });

  it('an update that began before another one cannot go on', async () => {
    const { phone, places, server } = await setUp();
    loadThree(server);
    server.pageSize = 2;
    const pages: PlacesPage[] = [];
    for (let after: string | null = null; pages.length < 2;) {
      const page = server.page('synthetic-1', 1, after) as PlacesPage;
      pages.push(page);
      after = page.next_after;
    }
    const [first, second] = pages;
    if (first === undefined || second === undefined) throw new Error('There are two pages.');
    const before = heldOn(phone);
    const one = await places.beginUpdate();
    await one.apply(first);
    const other = await places.beginUpdate();
    await expect(one.apply(second)).rejects.toThrow('gone');
    await other.apply(first);
    expect(heldOn(phone)).toEqual({ ...before, aside: 2 });
    await other.apply(second);
    server.pageSize = 500;
    expectInStep(phone, server);
  });

  it('nor one whose pages went with a damaged copy', async () => {
    const { phone, places, server } = await setUp();
    loadThree(server);
    server.pageSize = 2;
    const update = await places.beginUpdate();
    const first = server.page('synthetic-1', 1, null) as PlacesPage;
    await update.apply(first);
    let isDamaged = true;
    phone.fault = (step) => {
      if (step.startsWith('bring')) isDamaged = false;
      else if (isDamaged) failing(/WHERE p\.id/, 11)(step);
    };
    expect(await places.get(server.named('Mysuru').id)).not.toBeNull();
    const second = server.page('synthetic-1', 1, first.next_after) as PlacesPage;
    await expect(update.apply(second)).rejects.toThrow('gone');
    expect(heldOn(phone)).toEqual(listIn(APP));
    server.pageSize = 500;
    await updateFrom(server, places);
    expectInStep(phone, server);
  });

  it('nor one that was told the version of a copy which was just found damaged', async () => {
    const { phone, places, server } = await setUp();
    const { added } = loadThree(server);
    await updateFrom(server, places);
    server.load([{ id: added.id, name_en: 'Third version' }]);
    let isDamaged = true;
    phone.fault = (step) => {
      if (step.startsWith('bring')) isDamaged = false;
      else if (isDamaged) failing(/WHERE p\.id/, 11)(step);
    };
    // The damaged copy answers the second question before it is closed.
    const [, update] = await Promise.all([
      places.get(server.named('Mysuru').id),
      places.beginUpdate(),
    ]);
    expect(update.version).toBe(2);
    const page = server.page('synthetic-1', update.version, null) as PlacesPage;
    await expect(update.apply(page)).rejects.toThrow('gone');
    expect(heldOn(phone)).toEqual(listIn(APP));
    await updateFrom(server, places);
    expectInStep(phone, server);
  });
});

describe('an update that does not work leaves the list as it was', () => {
  it.each([
    ['a page cannot be written', /INSERT OR REPLACE INTO place_staging/, 10],
    ['the phone is full in the middle', /INSERT INTO place_word/, 13],
    ['the phone is full at the end', /COMMIT/, 13],
    ['the version cannot be written', /UPDATE place_meta/, 10],
  ])('where %s', async (_what, step, code) => {
    const { phone, places, server } = await setUp();
    loadThree(server);
    const before = heldOn(phone);
    phone.fault = failing(step, code);
    await expect(updateFrom(server, places)).rejects.toThrow('storage');
    phone.fault = () => undefined;
    expect(heldOn(phone)).toEqual(before);
    expect(await villages(places, 'belli')).toEqual(['Bellipura']);
    await updateFrom(server, places);
    expectInStep(phone, server);
  });

  it.each<[string, (server: FakePlaces) => void]>([
    [
      'a village lies in a hobli that nobody knows',
      (server) => {
        const hobli = { ...server.named('Sample Parijata'), id: id(77) };
        server.load([villageIn(hobli, 1, 'Nowhere', 'ಎಲ್ಲೂ ಇಲ್ಲ')]);
      },
    ],
    [
      'a level is one that this build does not know',
      (server) => {
        const village = villageIn(server.named('Sample Parijata'), 1, 'Hamlet', 'ಹಾಡಿ');
        server.load([{ ...village, level: 'hamlet' as PlaceSent['level'] }]);
      },
    ],
    [
      'a level is unknown and lies in nothing',
      (server) => {
        const [state] = listIn(APP).places.filter(({ level }) => level === 'state');
        if (state === undefined) throw new Error('There is a state.');
        server.load([{ ...state, id: id(3), level: 'country' as PlaceSent['level'] }]);
      },
    ],
    [
      'another name is of a place that nobody knows',
      (server) => server.load([], [{ id: id(2), area_id: id(77), alias: 'Nowhere' }]),
    ],
  ])('where %s', async (_what, load) => {
    const { phone, places, server } = await setUp();
    const before = heldOn(phone);
    load(server);
    await expect(updateFrom(server, places)).rejects.toThrow('1 places lie in none');
    expect(heldOn(phone)).toEqual(before);
  });

  it("and brings the app's own list where the copy proves to be damaged", async () => {
    const { phone, places, server } = await setUp();
    loadThree(server);
    phone.fault = failing(/DELETE FROM place_word/, 11);
    await expect(updateFrom(server, places)).rejects.toThrow('unreadable');
    const steps: string[] = [];
    phone.fault = (step) => void steps.push(step);
    await updateFrom(server, places);
    expect(steps.filter((step) => step.startsWith('bring'))).toHaveLength(1);
    expectInStep(phone, server);
  });
});

it('is whole wherever the app is ended, at every step of every page', async () => {
  const start = await setUp();
  loadThree(start.server);
  start.server.pageSize = 2;
  const before = heldOn(start.phone);
  const after = start.phone.twin();
  await updateFrom(start.server, startPlaces(after, APP));
  const settled = heldOn(after);
  expect(settled.version).toBe(2);

  const seen = new Set<number>();
  let kills = 0;
  for (let at = 1; ; at += 1) {
    const phone = start.phone.twin();
    let steps = 0;
    phone.fault = () => {
      if (++steps >= at) phone.kill();
    };
    const isOver = await updateFrom(start.server, startPlaces(phone, APP)).then(
      () => true,
      (error: unknown) => {
        if (!(error instanceof Killed)) throw error;
        return false;
      },
    );
    phone.fault = () => undefined;
    // Never something between the two lists, whoever opens the file next.
    const places = startPlaces(phone, APP);
    const { version } = await places.about();
    const { aside: _aside, ...list } = heldOn(phone);
    expect({ ...list, aside: 0 }).toEqual(version === 1 ? before : settled);
    seen.add(version);
    await updateFrom(start.server, places);
    expect(heldOn(phone)).toEqual(settled);
    if (isOver) break;
    kills += 1;
  }
  expect(kills).toBeGreaterThan(20);
  expect([...seen].sort()).toEqual([1, 2]);
});

it('lets everybody search while it writes', async () => {
  const { phone, places, server } = await setUp();
  loadThree(server);
  const found: string[][] = [];
  phone.fault = (step) => {
    // In the middle of the transaction that changes everything, another connection asks.
    if (/INSERT INTO place_word/.test(step)) {
      found.push(heldOn(phone).places.map(({ name_en }) => name_en));
    }
  };
  await updateFrom(server, places);
  phone.fault = () => undefined;
  expect(found).toHaveLength(1);
  expect(found[0]).toContain('Bellipura');
  expect(found[0]).not.toContain('Muttinapura');
});

it('takes a version in which every place of the state changed', async () => {
  const phone = new PhoneFolder();
  const places = startPlaces(phone, appList());
  const server = new FakePlaces(appList());
  server.pageSize = 1e6;
  const { areas } = server.page('synthetic-1', 0, null) as PlacesPage;
  server.load(areas.map((area) => ({ id: area.id, name_en: `${area.name_en} two` })));
  server.pageSize = 500;
  await updateFrom(server, places);
  const { version, count } = await places.about();
  expect({ version, count }).toEqual({ version: 2, count: areas.length });
  server.pageSize = 1e6;
  expectInStep(phone, server);
}, 60_000);
