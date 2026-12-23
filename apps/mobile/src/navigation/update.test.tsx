import { act, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Linking } from 'react-native';

import { fillForm, givenHousehold } from '@/dev/fill/fill-form';
import { Phone } from '@/dev/phone';
import { choose } from '@/dev/render';
import { bringToFront, loadPages, openApp, press, running, signInOn, tap } from '@/dev/whole-app';
import { ANNA, openStoreOn, saveAny } from '@/services/record-store/testing';
import type { RecordStore } from '@/services/record-store/store';
import { FakeServer } from '@/services/sync/testing';
import { STEPS } from '@/storage/migrations/steps';

const mockWhole = () => jest.requireActual<typeof import('@/dev/whole-app')>('@/dev/whole-app');
jest.mock('@/services/auth', () => mockWhole().auth);
jest.mock('@/services/local-store', () => mockWhole().localStore);
jest.mock('@/services/collection/app-form', () => mockWhole().appForm);
jest.mock('@/services/places/app-places', () => mockWhole().appPlaces);
jest.mock('@/services/sending', () => mockWhole().sending);
jest.mock('expo-network', () => mockWhole().network);
/** This app is build 7. */
jest.mock('expo-application', () => ({
  nativeApplicationVersion: '1.0.0',
  nativeBuildVersion: '7',
}));
loadPages();

const DAY_MS = 24 * 60 * 60 * 1000;
const FIRST_DAY = Date.parse('2027-03-08T06:00:00Z');
const STORE = 'https://store.example/community-census';
const openedLinks = () => jest.mocked(Linking.openURL).mock.calls.map(([link]) => link);

beforeEach(async () => {
  jest.useFakeTimers();
  jest.setSystemTime(FIRST_DAY);
  jest.spyOn(Linking, 'openURL').mockReset().mockResolvedValue(undefined);
  await act(() => choose({ language: 'en', languageChosen: 'yes' }));
});

/** What a check-in writes down (S17, S29). */
async function hears(phone: Phone, said: Readonly<Record<string, string>>): Promise<void> {
  const { member } = await openStoreOn(phone.disk);
  await member.database.write(async (transaction) => {
    for (const [key, value] of Object.entries(said)) {
      await transaction.run(
        `INSERT INTO phone_status (key, value) VALUES (?, ?)
         ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
        ...[key, value],
      );
    }
  });
  await member.database.close();
}
const signedInPhone = () => signInOn(new Phone(), ANNA, undefined, { device_id: ANNA });
const records = (): RecordStore => {
  const store = running.store.records();
  if (store === null) throw new Error('No store is open.');
  return store;
};
const settle = () =>
  act(async () => {
    do await jest.advanceTimersByTimeAsync(20);
    while (running.engine.status().isRunning);
  });
const gate = () => screen.queryByTestId('update');
const add = () => screen.getByTestId('add-household');
const isEnabled = (testID: string) =>
  screen.getByTestId(testID).props['accessibilityState']?.disabled !== true;

describe('a minimum above this app', () => {
  /** Three families wait and a form is filled in up to Review, all without a network. */
  async function begin(said: Readonly<Record<string, string>>) {
    const phone = await signedInPhone();
    const server = new FakeServer();
    server.sessions.set(`cca_${ANNA}`, ANNA);
    const app = await openApp(phone, '/', server.keys);
    await act(async () => {
      for (let one = 0; one < 3; one += 1) await saveAny(records());
      await fillForm(running.collection, running.places, givenHousehold(0));
    });
    await settle();
    await app.unmount();
    await hears(phone, said);
    return { phone, server };
  }

  it.each([
    { day: 0, now: false, isStopped: false },
    { day: 13, now: false, isStopped: false },
    { day: 14, now: false, isStopped: true },
    { day: 0, now: true, isStopped: true },
  ])(
    'on day $day, damaging: $now, stops new families: $isStopped, and nothing else',
    async ({ day, now, isStopped }) => {
      const { phone, server } = await begin({
        min_collect_build: '9',
        ...(now && { min_collect_now: 'true' }),
      });
      let app = await openApp(phone, '/', server.keys);
      expect(gate()).toHaveTextContent(
        now ? /This app is too old for new entries/ : /Please update the app by 22 Mar 2027/,
      );
      await press('go-on-without');
      if (day > 0) {
        await app.unmount();
        jest.setSystemTime(FIRST_DAY + day * DAY_MS);
        app = await openApp(phone, '/', server.keys);
        // It is told once more only when the day has come.
        expect(gate() !== null).toBe(isStopped);
        if (isStopped) await press('go-on-without');
      }

      expect(screen.queryByTestId('state-too-old') !== null).toBe(isStopped);
      expect(screen.queryByTestId('update-by-date') !== null).toBe(!isStopped);
      if (isStopped) {
        expect(add()).toBeDisabled();
        expect(screen.getByTestId('state-too-old')).toHaveTextContent(/too old for new entries/);
      } else {
        expect(add()).toBeEnabled();
        expect(screen.getByTestId('update-by-date')).toHaveTextContent(/by 22 Mar 2027/);
      }

      phone.census = server;
      await press('sync-status');
      await press('sync-now');
      await settle();
      expect(server.stored.size).toBe(3);
      await act(() => router.back());

      await press('add-household');
      expect(app.getPathname()).toBe(isStopped ? '/' : '/household');
      // My entries opens a form that is not finished. Until it does, the list of them is asked for.
      if (isStopped) {
        await act(() => running.collection.start());
        await act(() => router.push('/household'));
      }
      expect(screen.getByTestId('drafts')).toBeOnTheScreen();
      expect(isEnabled('start-new')).toBe(!isStopped);
      await press('resume-1');
      await press('save');
      await settle();
      expect(screen.getByTestId('saved')).toBeOnTheScreen();
      expect(screen.queryByTestId('add-next') !== null).toBe(!isStopped);
      expect(server.stored.size).toBe(4);
      expect(await records().listDrafts()).toEqual([]);
    },
  );

  it('that comes while a form is open lets it be finished, and then stops the next', async () => {
    const phone = await signedInPhone();
    await openApp(phone);
    await act(() => fillForm(running.collection, running.places, givenHousehold(0)));
    await press('add-household');
    expect(screen.getByTestId('step-review')).toBeOnTheScreen();
    await hears(phone, { min_collect_build: '9', min_collect_now: 'true' });
    await bringToFront();
    await settle();
    expect(screen.getByTestId('step-review')).toBeOnTheScreen();
    expect(gate()).toBeNull();
    await press('save');
    expect(screen.getByTestId('saved')).toBeOnTheScreen();
    expect(screen.queryByTestId('add-next')).toBeNull();
    const reason = within(screen.getByTestId('saved')).getByTestId('state-too-old');
    await tap(within(reason).getByRole('button', { name: 'Update the app' }));
    expect(gate()).toHaveTextContent(/This app is too old for new entries/);
    await press('go-on-without');
    expect(screen.getByTestId('saved')).toBeOnTheScreen();
    await press('done');
    expect(add()).toBeDisabled();
    expect(await records().listRecords()).toHaveLength(1);
  });

  it('that this app has reached says nothing any more, and its days are over', async () => {
    const phone = await signedInPhone();
    await hears(phone, { min_collect_build: '9', min_collect_now: 'true' });
    const app = await openApp(phone);
    await press('go-on-without');
    expect(add()).toBeDisabled();
    await app.unmount();
    await hears(phone, { min_collect_build: '7', min_collect_now: 'false' });
    await openApp(phone);
    expect(gate()).toBeNull();
    expect(add()).toBeEnabled();
    expect(screen.queryByTestId('state-too-old')).toBeNull();
  });
});

describe('a newer version in the store', () => {
  const NEWER = { latest_build: '9', latest_version: '1.2.0', store_url: STORE };

  it('is told at the start, and one button opens the store at the link of the server', async () => {
    const phone = await signedInPhone();
    await hears(phone, NEWER);
    await openApp(phone);
    expect(gate()).toHaveTextContent(/A new version of the app is ready/);
    expect(gate()).toHaveTextContent(/Version 1\.2\.0/);
    await press('update-now');
    expect(openedLinks()).toEqual([STORE]);
    expect(screen.queryByTestId('no-store')).toBeNull();
  });

  it.each([
    ['equal', { ...NEWER, latest_build: '7' }],
    ['older', { ...NEWER, latest_build: '6' }],
    ['absent', {}],
  ])('that is %s is no news', async (_which, said) => {
    const phone = await signedInPhone();
    await hears(phone, said);
    await openApp(phone);
    expect(gate()).toBeNull();
    expect(screen.queryByTestId('newer-version')).toBeNull();
    expect(add()).toBeEnabled();
  });

  it('is not told again to a member who has gone past it, but the next one is', async () => {
    const phone = await signedInPhone();
    await hears(phone, NEWER);
    let app = await openApp(phone);
    await press('go-on-without');
    expect(screen.queryByTestId('newer-version')).toBeNull();
    expect(add()).toBeEnabled();
    await app.unmount();
    app = await openApp(phone);
    expect(gate()).toBeNull();
    expect(screen.queryByTestId('newer-version')).toBeNull();
    await app.unmount();
    await hears(phone, { ...NEWER, latest_build: '10', latest_version: '1.3.0' });
    await openApp(phone);
    expect(gate()).toHaveTextContent(/Version 1\.3\.0/);
  });

  it('that comes while the app is used closes no page: Home tells of it afterwards', async () => {
    const phone = await signedInPhone();
    const app = await openApp(phone);
    await press('add-household');
    await hears(phone, NEWER);
    await bringToFront();
    await settle();
    expect(app.getPathname()).toBe('/household');
    expect(gate()).toBeNull();
    await tap(screen.getByRole('button', { name: 'Back' }));
    const notice = screen.getByTestId('newer-version');
    await tap(within(notice).getByRole('button', { name: 'Update the app' }));
    expect(app.getPathname()).toBe('/update');
    await press('go-on-without');
    expect(app.getPathname()).toBe('/');
    expect(screen.queryByTestId('newer-version')).toBeNull();
  });

  it('whose store does not open is given as a link to open by hand', async () => {
    jest.mocked(Linking.openURL).mockRejectedValue(new Error('No app opens it.'));
    const phone = await signedInPhone();
    await hears(phone, NEWER);
    await openApp(phone);
    await press('update-now');
    expect(screen.getByTestId('no-store')).toHaveTextContent(/^Could not open the store\./);
    const text = screen.getByTestId('store-link').children.join('');
    expect(text.replaceAll('\u200B', '')).toBe(STORE);
  });
});

it('the page itself leads Home where there is nothing to say', async () => {
  const app = await openApp(await signedInPhone(), '/update');
  expect(app.getPathname()).toBe('/');
  expect(gate()).toBeNull();
});

it('records of a newer app than this one lead to it too, with no way past it', async () => {
  const phone = await signedInPhone();
  const newer = { to: STEPS.length + 1, statements: ['CREATE TABLE later (key TEXT PRIMARY KEY)'] };
  const { member } = await openStoreOn(phone.disk, ANNA, [...STEPS, newer]);
  await member.database.close();
  await openApp(phone);
  expect(screen.queryByTestId('encryption-gate')).toBeNull();
  expect(gate()).toHaveTextContent(/This app is older than the records on this phone/);
  expect(within(screen.getByTestId('update')).getAllByRole('button')).toHaveLength(1);
  await press('update-now');
  expect(openedLinks()).toHaveLength(1);
});
