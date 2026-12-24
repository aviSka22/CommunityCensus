/** @jest-environment node */
import type { HeldPlaces } from '@/services/places/store';
import { carriedList, startPlaces } from '@/services/places/testing';
import { failing, PhoneFolder } from '@/storage/node/phone';

import { placesSection } from './places';

const phone = new PhoneFolder();
const mockPlaces: HeldPlaces = startPlaces(phone, carriedList());
jest.mock('@/services/places/app-places', () => ({
  get places() {
    return mockPlaces;
  },
}));

const [search] = placesSection.actions ?? [];
const found = async (isStillThere = () => true) =>
  Object.fromEntries((await search?.run(isStillThere))?.map(({ id, ...line }) => [id, line]) ?? []);
const engine = globalThis as { HermesInternal?: object };
afterEach(() => delete engine.HermesInternal);

it('names the list of places, its version and how many are in it', async () => {
  const { count } = await mockPlaces.about();
  expect(await placesSection.lines(() => true)).toEqual([
    { id: 'list', words: 'self_check.places_list', value: 'synthetic-1', ok: null },
    { id: 'version', words: 'self_check.places_version', value: '1', ok: null },
    { id: 'count', words: 'self_check.places_count', value: `${count}`, ok: null },
  ]);
});

it('searches a hundred times, and says how long one took and how much memory they left', async () => {
  const typed: string[] = [];
  const asked = jest.spyOn(mockPlaces, 'search').mockClear();
  let size = 20 * 1024 ** 2;
  engine.HermesInternal = { getInstrumentedStats: () => ({ js_heapSize: (size += 1024 ** 2) }) };
  const lines = await found();
  // Two look for the taluk and its villages, and the others for what somebody types there.
  typed.push(...asked.mock.calls.slice(2).map(([text]) => text));
  expect(typed).toHaveLength(100);
  expect(typed.every((text) => text !== '')).toBe(true);
  expect(typed.filter((text) => /[ಅ-ಹ]/.test(text))).toHaveLength(50);
  expect(lines['search-time']).toMatchObject({
    value: expect.stringMatching(/^\d+\.\d ms, \d+\.\d ms$/) as unknown,
    ok: true,
  });
  expect(lines['search-memory']).toMatchObject({ value: '1.0 MB', ok: true });
  asked.mockRestore();
});

it('says that it is wrong where one search takes a second or the memory grows by ten megabytes', async () => {
  let [now, size, looks] = [0, 0, 0];
  const clock = jest
    .spyOn(performance, 'now')
    .mockImplementation(() => (now += (looks += 1) === 20 ? 1000 : 1));
  engine.HermesInternal = {
    getInstrumentedStats: () => ({ js_heapSize: (size += 10 * 1024 ** 2) }),
  };
  const lines = await found();
  clock.mockRestore();
  expect(lines['search-time']).toMatchObject({ value: '1.0 ms, 1000.0 ms', ok: false });
  expect(lines['search-memory']).toMatchObject({ value: '10.0 MB', ok: false });
});

it('says nothing of the memory where the engine says nothing', async () => {
  expect((await found())['search-memory']).toMatchObject({ value: 'not known', ok: null });
});

it('stops when nobody looks any more', async () => {
  let looks = 0;
  expect(await found(() => (looks += 1) < 5)).toEqual({});
  expect(looks).toBe(5);
});

it('fails where the list cannot be opened, so that the screen says that this part is not read', async () => {
  const other = startPlaces(new PhoneFolder(), phone.path('places.db'));
  phone.fault = failing(/place_meta/);
  await expect(mockPlaces.about()).rejects.toThrow('storage failed');
  await expect(placesSection.lines(() => true)).rejects.toThrow('storage failed');
  phone.fault = () => undefined;
  expect((await other.about()).version).toBe(1);
});
