import { act, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { fillForm, givenHousehold } from '@/dev/fill/fill-form';
import { Phone } from '@/dev/phone';
import { choose } from '@/dev/render';
import { loadPages, openApp, press, running, signInOn, until } from '@/dev/whole-app';
import { fixOf } from '@/services/location/testing';
import { quiet } from '@/services/collection/testing';
import { FakeServer } from '@/services/sync/testing';

const mockWhole = () => jest.requireActual<typeof import('@/dev/whole-app')>('@/dev/whole-app');
jest.mock('@/services/auth', () => mockWhole().auth);
jest.mock('@/services/local-store', () => mockWhole().localStore);
jest.mock('@/services/collection/app-form', () => mockWhole().appForm);
jest.mock('@/services/places/app-places', () => mockWhole().appPlaces);
jest.mock('@/services/sending', () => mockWhole().sending);
jest.mock('expo-network', () => mockWhole().network);
loadPages();

const ANNA_ID = '5f0c9b52-8a6b-4f3e-9d0f-2f6f3f0a1b01';
const signedInPhone = () => signInOn(new Phone(), ANNA_ID, undefined, { device_id: ANNA_ID });

beforeEach(() => act(() => choose({ language: 'en', languageChosen: 'yes' })));

it('says why before the system asks, goes Home by Back, and says it no second time', async () => {
  const phone = await signedInPhone();
  phone.location.isAsked = false;
  const app = await openApp(phone);
  await press('add-household');
  expect(app.getPathname()).toBe('/household');
  expect(screen.getByTestId('why-location')).toBeOnTheScreen();
  // The page has no Back of its own. The phone's own leads around no question: it leads Home.
  await act(() => router.back());
  expect(app.getPathname()).toBe('/');
  expect(phone.location.wanted).toEqual([]);
  await press('add-household');
  await press('why-location-continue');
  expect(screen.getByTestId('step-meeting')).toBeOnTheScreen();
  expect(phone.location.wanted).toEqual(['ask']);
  await press('back');
  await press('add-household');
  expect(screen.getByTestId('step-meeting')).toBeOnTheScreen();
  expect(phone.location.wanted).toEqual(['ask']);
});

it('wants nothing of the phone on Home, in five minutes before a household or after one', async () => {
  const phone = await signedInPhone();
  const { location } = phone;
  const app = await openApp(phone);
  const fiveMinutesOnHome = async () => {
    expect(app.getPathname()).toBe('/');
    const before = [...location.wanted];
    await act(() => jest.advanceTimersByTimeAsync(5 * 60_000));
    expect(location.wanted).toEqual(before);
    expect(location.listeners).toBe(0);
  };
  await fiveMinutesOnHome();
  await act(() => fillForm(running.collection, running.places, givenHousehold(0)));
  await press('add-household');
  expect(location.listeners).toBe(1);
  await press('save');
  await press('done');
  await fiveMinutesOnHome();
});

it('writes where the house is into its record, and nowhere else', async () => {
  const phone = await signedInPhone();
  const census = new FakeServer();
  census.sessions.set(`cca_${ANNA_ID}`, ANNA_ID);
  const asked: string[] = [];
  phone.census = {
    fetch(url, init) {
      asked.push(`${String(url)} ${JSON.stringify([...new Headers(init?.headers)])}`);
      return census.fetch(url, init);
    },
  };
  const printed: unknown[] = [];
  const consoles = (['debug', 'info', 'log', 'warn', 'error'] as const).map((how) =>
    jest.spyOn(console, how).mockImplementation((...line) => void printed.push(line)),
  );
  const app = await openApp(phone, '/', census.keys);
  await act(() => fillForm(running.collection, running.places, givenHousehold(0)));
  await press('add-household');
  await act(async () => {
    phone.location.give(fixOf(8, 12.345678, 76.543219));
    await quiet();
  });
  const shown = [app.toJSON()];
  await press('location-line');
  expect(screen.getByText('Found, within 8 metres')).toBeOnTheScreen();
  shown.push(app.toJSON());
  await press('close');
  await press('save');
  shown.push(app.toJSON());
  const addresses = [app.getPathnameWithParams()];
  await until(() => census.stored.size === 1);
  consoles.forEach((spy) => spy.mockRestore());

  const [stored] = [...census.stored.values()];
  expect(JSON.parse(String(stored?.bytes))).toMatchObject({
    location: { lat_ud: 12_345_678, lon_ud: 76_543_219, accuracy_m: 8 },
  });
  const where = /12345678|76543219|12\.345|76\.543/;
  expect(JSON.stringify({ shown, asked, addresses, printed })).not.toMatch(where);
  expect(asked).not.toEqual([]);
});
