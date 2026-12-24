import { act } from '@testing-library/react-native';

import { ANNA, Phone } from '@/dev/phone';
import { choose } from '@/dev/render';
import {
  censusFor,
  listOfApp,
  loadPages,
  openApp,
  running,
  signInOn,
  until,
} from '@/dev/whole-app';
import { FakeForms } from '@/services/form-engine/definitions/testing';
import { FakePlaces } from '@/services/places/testing';

const mockWhole = () => jest.requireActual<typeof import('@/dev/whole-app')>('@/dev/whole-app');
jest.mock('@/services/auth', () => mockWhole().auth);
jest.mock('@/services/local-store', () => mockWhole().localStore);
jest.mock('@/services/collection/app-form', () => mockWhole().appForm);
jest.mock('@/services/places/app-places', () => mockWhole().appPlaces);
jest.mock('@/services/sending', () => mockWhole().sending);
jest.mock('expo-network', () => mockWhole().network);

const ANNA_ID = '5f0c9b52-8a6b-4f3e-9d0f-2f6f3f0a1b01';
const NEW = '22222222-0000-4000-8000-000000000001';

/**
 * The operator has renamed a village, retired another one and added a third since this app was
 * built. Anna is signed in on a phone that asks this server.
 */
async function setUp() {
  const server = new FakePlaces(listOfApp());
  const [renamed, retired] = [server.named('Bellipura'), server.named('Kogilekoppa')];
  server.load([
    { id: renamed.id, name_en: 'Muttinapura', name_kn: 'ಮುತ್ತಿನಪುರ' },
    { id: retired.id, status: 'retired' },
    { ...renamed, id: NEW, name_en: 'Navilukatte', name_kn: 'ನವಿಲುಕಟ್ಟೆ' },
  ]);
  server.sessions.set(`cca_${ANNA_ID}`, ANNA_ID);
  const phone = await signInOn(new Phone(), ANNA_ID, ANNA, { device_id: ANNA_ID });
  phone.reference.places = server;
  censusFor(phone, ANNA_ID);
  return { server, phone, renamed, retired, taluk: renamed.taluk_id ?? '' };
}
/** The app is opened, and goes on until its list has this version. */
async function openUntil(phone: Phone, version: number) {
  await openApp(phone);
  let held = 0;
  await until(() => {
    void running.places.about().then((list) => (held = list.version));
    return held === version;
  });
}
const found = async (typed: string, within: string) => {
  const where = { level: 'village', within, language: 'en' } as const;
  return (await running.places.search(typed, where)).places.map(({ names }) => names.en);
};

loadPages();
beforeEach(() => act(() => choose({ language: 'en', languageChosen: 'yes' })));

it('brings a renamed, a retired and a new village in one opening, with no new app', async () => {
  const { server, phone, renamed, retired, taluk } = await setUp();
  const forms = new FakeForms();
  forms.sessions.set(`cca_${ANNA_ID}`, ANNA_ID);
  phone.reference.forms = forms;
  let formsBefore = 0;
  server.reply = (page) => {
    formsBefore = forms.asked.length;
    return page;
  };
  await openUntil(phone, 2);
  expect(server.asked).toEqual([{ since: 1, after: null }]);
  expect(formsBefore).toBe(1);
  expect(await found('mutti', taluk)).toEqual(['Muttinapura']);
  expect(await found('ನವಿಲು', taluk)).toEqual(['Navilukatte']);
  for (const gone of ['bellipura', 'kogilekoppa']) expect(await found(gone, taluk)).toEqual([]);
  // What a record names has its names for ever.
  const { places } = running;
  expect(await places.get(retired.id)).toMatchObject({
    names: { en: 'Kogilekoppa' },
    isRetired: true,
  });
  expect((await places.get(renamed.id))?.names.en).toBe('Muttinapura');
});

it('keeps the list of before where the answer is cut off, until the next opening', async () => {
  const { server, phone, taluk } = await setUp();
  server.pageSize = 2;
  server.reply = (page) => {
    if (server.asked.length === 2) throw new TypeError();
    return page;
  };
  await openApp(phone);
  await until(() => server.asked.length === 2);
  expect((await running.places.about()).version).toBe(1);
  expect(await found('bellipura', taluk)).toEqual(['Bellipura']);
  expect(await found('navilukatte', taluk)).toEqual([]);

  server.reply = (page) => page;
  await openUntil(phone, 2);
  expect(await found('navilukatte', taluk)).toEqual(['Navilukatte']);
});

it('has the list of the app on a phone that finds no network', async () => {
  const { phone, taluk } = await setUp();
  phone.reference.places = undefined;
  phone.census = null;
  await openUntil(phone, 1);
  expect(await found('bellipura', taluk)).toEqual(['Bellipura']);
});
