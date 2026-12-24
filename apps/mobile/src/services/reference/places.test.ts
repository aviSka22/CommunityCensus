/** @jest-environment node */
import { statSync } from 'node:fs';

import { createClient } from '@/network/client';
import {
  carriedList,
  FakePlaces,
  listIn,
  startPlaces,
  type PlaceSent,
} from '@/services/places/testing';
import { ANNA } from '@/services/record-store/testing';
import { failing, PhoneFolder } from '@/storage/node/phone';

import { createPlacesFetch } from './places';

/** Not called like the one that the app carries today, so that a question has to name what is held. */
const LIST = carriedList("UPDATE place_meta SET list_id = 'some-list-7'");
const COPY = 'places.db';

/** Anna is signed in on a phone with the list of the app, and asks this server for its changes. */
function setUp(server = new FakePlaces(LIST)) {
  const phone = new PhoneFolder();
  const places = startPlaces(phone, LIST);
  server.sessions.set(`cca_${ANNA}`, ANNA);
  const now: { open: { memberId: string } | null } = { open: { memberId: ANNA } };
  const client = createClient({
    ...{ baseUrl: 'https://census.example', appVersion: '0.1.0', appBuild: '1' },
    ...{ platform: 'android', osVersion: '14', newKey: () => 'key' },
    credentials: {
      installId: () => 'install-1',
      accessToken: (memberId) => (memberId === now.open?.memberId ? `cca_${memberId}` : null),
      renew: () => Promise.resolve(null),
    },
    fetch: server.fetch as typeof fetch,
  });
  const fetchPlaces = createPlacesFetch({
    server: client,
    open: { records: () => now.open },
    places,
  });
  return { phone, places, server, now, fetchPlaces };
}
const heldOn = (phone: PhoneFolder) => listIn(phone.path(COPY));
/** The next version gives these places another English name, "1" and so on. */
function rename(server: FakePlaces, count: number) {
  const villages = listIn(LIST).places.filter(({ level }) => level === 'village');
  const renamed = villages.slice(0, count).map(({ id }, at) => ({ id, name_en: `New ${at + 1}` }));
  expect(renamed).toHaveLength(count);
  server.load(renamed);
  return renamed;
}
const namedNew = (phone: PhoneFolder) =>
  heldOn(phone).places.filter(({ name_en: name }: PlaceSent) => name.startsWith('New ')).length;

describe('the question for the places', () => {
  it('starts from the version that is held, of the list that is held', async () => {
    const { phone, server, places, fetchPlaces } = setUp();
    expect(await fetchPlaces()).toBe('nothing_new');
    const [village] = rename(server, 1);
    expect(await fetchPlaces()).toBe('applied');
    expect((await places.get(village?.id ?? ''))?.names.en).toBe('New 1');
    expect(await fetchPlaces()).toBe('nothing_new');
    expect(server.asked).toEqual([1, 1, 2].map((since) => ({ since, after: null })));
    expect(heldOn(phone).version).toBe(2);
  });

  it('goes on until every page is here, and takes them over together', async () => {
    const { phone, server, places, fetchPlaces } = setUp();
    server.pageSize = 2;
    rename(server, 5);
    const versions: number[] = [];
    server.reply = async (page) => {
      versions.push((await places.about()).version);
      return page;
    };
    expect(await fetchPlaces()).toBe('applied');
    expect(server.asked.map(({ since }) => since)).toEqual([1, 1, 1]);
    expect(new Set(server.asked.map(({ after }) => after)).size).toBe(3);
    // Until the last page is here the phone has the list of before.
    expect(versions).toEqual([1, 1, 1]);
    expect(heldOn(phone).version).toBe(2);
    expect(namedNew(phone)).toBe(5);
  });

  it('that loses the network between two pages leaves the list, and begins again later', async () => {
    const { phone, server, places, fetchPlaces } = setUp();
    server.pageSize = 2;
    rename(server, 5);
    server.reply = (page) => {
      if (server.asked.length === 2) throw new TypeError();
      return page;
    };
    expect(await fetchPlaces()).toBe('failed');
    expect((await places.about()).version).toBe(1);
    expect((await places.search('new', { level: 'village', language: 'en' })).places).toEqual([]);
    server.asked.length = 0;
    server.reply = (page) => page;
    expect(await fetchPlaces()).toBe('applied');
    expect(server.asked[0]).toEqual({ since: 1, after: null });
    expect(namedNew(phone)).toBe(5);
    expect(heldOn(phone).aside).toBe(0);
  });
});

describe('the list stays as it is', () => {
  it.each<[string, (server: FakePlaces) => void]>([
    ['there is no network', (server) => (server.reply = () => Promise.reject(new TypeError()))],
    ['what comes is the page of a hotel', (server) => (server.reply = () => '<html></html>')],
    ['the server has another list', (server) => (server.listId = 'karnataka-1')],
    ['the server has an earlier version of it', (server) => (server.version = 0)],
    ['the server does not know who asks', (server) => server.sessions.clear()],
  ])('where %s, and is asked for as before the next time', async (_what, spoil) => {
    const { phone, server, places, fetchPlaces } = setUp();
    await fetchPlaces();
    const before = heldOn(phone);
    server.asked.length = 0;
    spoil(server);
    expect(await fetchPlaces()).toBe('failed');
    expect(await fetchPlaces()).toBe('failed');
    // Never from 0: that would bring the whole list again.
    expect(server.asked).toEqual([1, 1].map((since) => ({ since, after: null })));
    expect(heldOn(phone)).toEqual(before);
    expect((await places.search('mys', { level: 'taluk', language: 'en' })).places).toHaveLength(1);
  });

  it('where the phone is full, until it is not', async () => {
    const { phone, server, fetchPlaces } = setUp();
    await fetchPlaces();
    rename(server, 3);
    phone.fault = failing(/UPDATE place_meta/, 13);
    expect(await fetchPlaces()).toBe('failed');
    phone.fault = () => undefined;
    expect(heldOn(phone)).toMatchObject({ version: 1, aside: 0 });
    expect(await fetchPlaces()).toBe('applied');
    expect(namedNew(phone)).toBe(3);
  });

  it('where an update could take the last room of the phone, and nothing is asked until it cannot', async () => {
    const { phone, places, server, fetchPlaces } = setUp();
    await places.about();
    rename(server, 1);
    phone.freeBytes = 2 * statSync(phone.path(COPY)).size + 10 * 1024 * 1024 - 1;
    expect(await fetchPlaces()).toBe('failed');
    expect(server.asked).toEqual([]);
    expect(heldOn(phone).version).toBe(1);
    phone.freeBytes += 1;
    expect(await fetchPlaces()).toBe('applied');
  });

  it('where the server says that there is more and gives nothing more', async () => {
    const { phone, server, fetchPlaces } = setUp();
    rename(server, 1);
    server.reply = (page) => ({ ...page, has_more: true });
    expect(await fetchPlaces()).toBe('failed');
    expect(server.asked).toHaveLength(2);
    server.reply = (page) => ({ ...page, has_more: true, next_after: null });
    expect(await fetchPlaces()).toBe('failed');
    expect(server.asked).toHaveLength(3);
    server.reply = (page) => ({ ...page, has_more: true, next_after: 'the same again' });
    expect(await fetchPlaces()).toBe('failed');
    expect(server.asked).toHaveLength(5);
    expect(heldOn(phone).version).toBe(1);
  });
});

it('makes the list ready before anybody looks for a place, also without a network', async () => {
  const { phone, server, fetchPlaces } = setUp();
  server.reply = () => Promise.reject(new TypeError());
  expect(Object.keys(phone.look())).toEqual([]);
  expect(await fetchPlaces()).toBe('failed');
  expect(heldOn(phone).version).toBe(1);
});

it('asks nothing, and opens nothing, where nobody is signed in', async () => {
  const { phone, server, now, fetchPlaces } = setUp();
  now.open = null;
  expect(await fetchPlaces()).toBe('failed');
  expect(server.asked).toEqual([]);
  expect(Object.keys(phone.look())).toEqual([]);
});

it('fails nobody where the list cannot be opened, and asks nothing then', async () => {
  const { phone, server, fetchPlaces } = setUp();
  phone.fault = failing(/^bring/, 13);
  expect(await fetchPlaces()).toBe('failed');
  expect(server.asked).toEqual([]);
  phone.fault = () => undefined;
  expect(await fetchPlaces()).toBe('nothing_new');
});
