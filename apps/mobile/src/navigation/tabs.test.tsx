import { act, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';

import { onceForTwo } from '@/design-system/base/second-tap';
import { Phone } from '@/dev/phone';
import { choose } from '@/dev/render';
import {
  followBack,
  loadPages,
  openApp,
  press,
  pressBack,
  signInOn,
  tap,
  user,
} from '@/dev/whole-app';
import type { ProfileRowProps } from '@/screens/home/ProfileRow';

import { TABS } from './tabs';

const mockWhole = () => jest.requireActual<typeof import('@/dev/whole-app')>('@/dev/whole-app');
jest.mock('@/services/auth', () => mockWhole().auth);
jest.mock('@/services/local-store', () => mockWhole().localStore);
jest.mock('@/services/collection/app-form', () => mockWhole().appForm);
jest.mock('@/services/places/app-places', () => mockWhole().appPlaces);
jest.mock('@/services/sending', () => mockWhole().sending);
jest.mock('expo-network', () => mockWhole().network);
/** Its row of the member is drawn each time that Home is. */
const mockHomeDrawn = jest.fn();
jest.mock('@/screens/home/ProfileRow', () => {
  const { ProfileRow } = jest.requireActual<typeof import('@/screens/home/ProfileRow')>(
    '@/screens/home/ProfileRow',
  );
  return {
    ProfileRow(props: ProfileRowProps) {
      mockHomeDrawn();
      return ProfileRow(props);
    },
  };
});
loadPages();

type Page = 'home' | 'entries' | 'announcements';
const ANNA_ID = '5f0c9b52-8a6b-4f3e-9d0f-2f6f3f0a1b01';

beforeEach(async () => {
  followBack();
  await act(() => choose({ language: 'en', languageChosen: 'yes' }));
});
afterEach(() => jest.restoreAllMocks());

const signedInPhone = () => signInOn(new Phone(), ANNA_ID, undefined, { device_id: ANNA_ID });
const open = async (address?: string) => openApp(await signedInPhone(), address);
/** The bar of one page: a page that was left is still there, behind the one that shows. */
const bar = (page: Page) => within(screen.getByTestId(page)).getAllByRole('tab');
const tabIn = (page: Page, name: string) =>
  within(screen.getByTestId(page)).getByRole('tab', { name });

describe('the tabs', () => {
  it('are Home, My entries and News, and the app opens on Home', async () => {
    const app = await open();
    expect(app.getPathname()).toBe('/');
    expect(bar('home').map((one) => one.props['accessibilityLabel'] as string)).toEqual([
      'Home',
      'My entries',
      'News',
    ]);
    expect(TABS.length).toBeLessThanOrEqual(4);
  });

  it.each<[Page, string, string]>([
    ['home', 'Home', '/'],
    ['entries', 'My entries', '/entries'],
    ['announcements', 'News', '/announcements'],
  ])('%s: its tab opens it, and says that it is the chosen one', async (page, name, address) => {
    const app = await open(address === '/' ? '/entries' : '/');
    await tap(tabIn(address === '/' ? 'entries' : 'home', name));
    expect(app.getPathname()).toBe(address);
    const selected = bar(page).map(
      (one) => (one.props['accessibilityState'] as { selected: boolean }).selected,
    );
    expect(selected).toEqual(TABS.map(({ href }) => href === address));
    expect(tabIn(page, name)).toBeSelected();
  });

  it.each(['/entries', '/announcements'] as const)(
    'Back leads from %s to Home, and from Home out of the app',
    async (address) => {
      const app = await open();
      await act(() => router.navigate(address));
      expect(app.getPathname()).toBe(address);
      expect(await pressBack()).toBe(true);
      expect(app.getPathname()).toBe('/');
      expect(await pressBack()).toBe(false);
    },
  );

  it('Back leads to Home at once, however many tabs were looked at', async () => {
    const app = await open();
    for (const [from, name] of [
      ['home', 'My entries'],
      ['entries', 'News'],
      ['announcements', 'My entries'],
    ] as const) {
      await tap(tabIn(from, name));
    }
    expect(app.getPathname()).toBe('/entries');
    expect(await pressBack()).toBe(true);
    expect(app.getPathname()).toBe('/');
    expect(await pressBack()).toBe(false);
  });

  it('two quick taps on a tab open it once', async () => {
    const app = await open();
    await tap(tabIn('home', 'My entries'));
    // The second one lands on the bar of the page that has come.
    await user.press(tabIn('entries', 'My entries'));
    expect(app.getPathname()).toBe('/entries');
    expect(await pressBack()).toBe(true);
    expect(await pressBack()).toBe(false);
  });

  it('take no second tap of a double tap on what stood in their place', async () => {
    const app = await open();
    // Done on Saved is one such button: Home comes, and its tabs stand where the finger is.
    onceForTwo(() => undefined)();
    await user.press(tabIn('home', 'News'));
    expect(app.getPathname()).toBe('/');
  });

  it.each(['the form', 'the sign-in'])('%s covers them', async (page) => {
    const app = await open();
    if (page === 'the form') await press('add-household');
    else await act(() => router.navigate('/mobile'));
    expect(app.getPathname()).toBe(page === 'the form' ? '/household' : '/mobile');
    // The page on top is none of the tabs: it stands above all of them in the app's own stack.
    expect(app.getSegments()).not.toContain('(tabs)');
    expect(await pressBack()).toBe(true);
    expect(app.getPathname()).toBe('/');
    expect(await pressBack()).toBe(false);
  });

  it('are not drawn again at each answer in the form that covers them', async () => {
    await open();
    await press('add-household');
    expect(mockHomeDrawn).toHaveBeenCalled();
    mockHomeDrawn.mockClear();
    await press('choice-yes');
    await press('next');
    await tap(within(screen.getByTestId('field-consent_count')).getByTestId('choice-yes'));
    expect(mockHomeDrawn).not.toHaveBeenCalled();
  });

  it.each(['/entries', '/announcements'])(
    'a link opens %s, and Back leads Home',
    async (address) => {
      const app = await open(address);
      expect(app.getPathname()).toBe(address);
      expect(await pressBack()).toBe(true);
      expect(app.getPathname()).toBe('/');
    },
  );
});

describe('a page that later stages fill', () => {
  it('My entries says what will stand there, and its button begins a household', async () => {
    const app = await open('/entries');
    const page = within(screen.getByTestId('entries'));
    expect(page.getByText('Families you add appear here.')).toBeOnTheScreen();
    await tap(page.getByRole('button', { name: 'Add household' }));
    expect(app.getPathname()).toBe('/household');
    expect(screen.getByTestId('step-meeting')).toBeOnTheScreen();
  });

  it('Announcements says so too, and has nothing to press but the tabs', async () => {
    await open('/announcements');
    const page = within(screen.getByTestId('announcements'));
    expect(page.getByRole('header', { name: 'Announcements' })).toBeOnTheScreen();
    expect(page.getByText('Announcements for you appear here.')).toBeOnTheScreen();
    expect(page.queryAllByRole('button')).toHaveLength(0);
  });
});

it('a household that is over leads back to the tab that it was begun from', async () => {
  const app = await open('/entries');
  await press('add-household');
  await act(() => router.back());
  expect(app.getPathname()).toBe('/entries');
  await act(() => router.back());
  expect(app.getPathname()).toBe('/');
  await press('add-household');
  await act(() => router.back());
  expect(app.getPathname()).toBe('/');
  expect(router.canGoBack()).toBe(false);
});
