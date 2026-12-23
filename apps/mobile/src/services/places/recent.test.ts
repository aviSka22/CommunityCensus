/** @jest-environment node */
import { ANNA, NOW, openStoreOn } from '@/services/record-store/testing';
import type { Place } from '@/services/record-store/types';
import { STEPS } from '@/storage/migrations/steps';
import { failing, PhoneFolder } from '@/storage/node/phone';

import { createPlaceLists, NO_RECENT_PLACES, openRecentPlaces } from './recent';
import { carriedList, FakePlaces, listIn, startPlaces, updateFrom } from './testing';

const LIST = carriedList();
const server = new FakePlaces(LIST);
const mysuru = server.named('Mysuru', 'taluk');
const nanjangud = server.named('Nanjangud', 'taluk');
/** What the flow has when somebody presses Save in the village of this ID. */
const placeOf = (village: string, taluk = mysuru.id): Place => ({
  ...{ district_id: mysuru.id, taluk_id: taluk, hobli_id: mysuru.id },
  village_id: village,
});
const villages = Array.from({ length: 8 }, (_, at) => `village-${at + 1}`);

/** The app of a member, a second later at every note. */
async function start(phone = new PhoneFolder(), steps = STEPS) {
  let seconds = 0;
  const clock = { now: () => new Date(NOW.getTime() + 1000 * seconds++) };
  const { member } = await openStoreOn(phone, ANNA, steps);
  return { phone, member, recent: openRecentPlaces(member, clock) };
}

describe('the villages that a member chose', () => {
  it('stand by their taluk, the last one first, each of them once', async () => {
    const { recent } = await start();
    expect(await recent.inTaluk(mysuru.id)).toEqual([]);
    for (const village of ['village-1', 'village-2', 'village-3', 'village-1']) {
      await recent.note(placeOf(village));
    }
    await recent.note(placeOf('elsewhere', nanjangud.id));
    expect(await recent.inTaluk(mysuru.id)).toEqual(['village-1', 'village-3', 'village-2']);
    expect(await recent.inTaluk(nanjangud.id)).toEqual(['elsewhere']);
  });

  it('are there after the app was closed, and keep the time of the last choice', async () => {
    const { phone, member, recent } = await start();
    await recent.note(placeOf('village-1'));
    await recent.note(placeOf('village-2'));
    await member.database.close();
    const later = await start(phone);
    expect(await later.recent.inTaluk(mysuru.id)).toEqual(['village-2', 'village-1']);
    expect(await later.member.database.all('SELECT * FROM place_recent')).toEqual([
      { area_id: 'village-1', taluk_id: mysuru.id, used_at: '2027-03-08T05:46:03Z' },
      { area_id: 'village-2', taluk_id: mysuru.id, used_at: '2027-03-08T05:46:04Z' },
    ]);
  });

  it('stand in the order of the choices also within one second', async () => {
    const { member } = await start();
    const recent = openRecentPlaces(member, { now: () => NOW });
    for (const village of villages.slice(0, 3)) await recent.note(placeOf(village));
    expect(await recent.inTaluk(mysuru.id)).toEqual(['village-3', 'village-2', 'village-1']);
  });

  it('are missed by nobody where they cannot be read or written', async () => {
    const { phone, recent } = await start();
    await recent.note(placeOf('village-1'));
    phone.fault = failing(/place_recent/);
    await expect(recent.note(placeOf('village-2'))).resolves.toBeUndefined();
    expect(await recent.inTaluk(mysuru.id)).toEqual([]);
    phone.fault = () => undefined;
    expect(await recent.inTaluk(mysuru.id)).toEqual(['village-1']);
  });

  it('are none in a file whose structure stayed older, and nothing is asked of it', async () => {
    const { phone, member, recent } = await start(new PhoneFolder(), STEPS.slice(0, 4));
    expect(member.structure).toBe(4);
    const steps: string[] = [];
    phone.fault = (step) => void steps.push(step);
    expect(recent).toBe(NO_RECENT_PLACES);
    await recent.note(placeOf('village-1'));
    expect(await recent.inTaluk(mysuru.id)).toEqual([]);
    expect(steps).toEqual([]);
  });
});

describe('what the pickers offer of them', () => {
  const offered = listIn(LIST).places.filter(
    (one) => one.taluk_id === mysuru.id && one.hobli_id !== null && one.status === 'active',
  );
  const listsOf = (ids: readonly string[]) => {
    const places = startPlaces(new PhoneFolder(), LIST);
    const recent = { ...NO_RECENT_PLACES, inTaluk: () => Promise.resolve(ids) };
    return { places, lists: createPlaceLists(places, () => recent) };
  };

  it('is five of them at most, with their names, the last one first', async () => {
    const ids = offered.map(({ id }) => id).reverse();
    expect(ids.length).toBeGreaterThan(5);
    const found = await listsOf(ids).lists.recent(mysuru.id);
    expect(found.map(({ id }) => id)).toEqual(ids.slice(0, 5));
    expect(found[0]?.taluk?.names.en).toBe('Mysuru');
  });

  it('is never one that is retired, or that the list does not know', async () => {
    const ids = offered.map(({ id }) => id);
    const [first = '', ...others] = ids;
    const { places, lists } = listsOf([first, 'of-another-list', ...others]);
    const found = async () => (await lists.recent(mysuru.id)).map(({ id }) => id);
    expect(await found()).toEqual(ids.slice(0, 5));
    const next = new FakePlaces(LIST);
    next.load([{ id: first, status: 'retired' }]);
    await updateFrom(next, places);
    // The one after them takes its room.
    expect(await found()).toEqual(ids.slice(1, 6));
  });

  it('is of who is signed in when it is asked, and the search is that of the list', async () => {
    const places = startPlaces(new PhoneFolder(), LIST);
    const [first, second] = offered.map(({ id }) => id) as [string, string];
    let recent = { ...NO_RECENT_PLACES, inTaluk: () => Promise.resolve([first]) };
    const lists = createPlaceLists(places, () => recent);
    expect((await lists.recent(mysuru.id)).map(({ id }) => id)).toEqual([first]);
    recent = { ...NO_RECENT_PLACES, inTaluk: () => Promise.resolve([second]) };
    expect((await lists.recent(mysuru.id)).map(({ id }) => id)).toEqual([second]);
    const where = { level: 'taluk', language: 'en' } as const;
    expect(await lists.search('mysuru', where)).toEqual(await places.search('mysuru', where));
  });
});
