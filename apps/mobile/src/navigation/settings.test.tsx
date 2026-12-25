import { act, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { StyleSheet, type ViewStyle } from 'react-native';

import { colors, scale } from '@/design-system/tokens';
import { fillForm, givenFamily } from '@/dev/fill/fill-form';
import { Phone } from '@/dev/phone';
import { choose, chosenOnPhone, scalePhone } from '@/dev/render';
import {
  bringToFront,
  followBack,
  loadPages,
  openApp,
  press,
  pressBack,
  running,
  signInOn,
  tap,
  type,
} from '@/dev/whole-app';
import { NoAnswer } from '@/network/errors';

const mockWhole = () => jest.requireActual<typeof import('@/dev/whole-app')>('@/dev/whole-app');
jest.mock('@/services/auth', () => mockWhole().auth);
jest.mock('@/services/local-store', () => mockWhole().localStore);
jest.mock('@/services/collection/app-form', () => mockWhole().appForm);
jest.mock('@/services/places/app-places', () => mockWhole().appPlaces);
jest.mock('@/services/sending', () => mockWhole().sending);
jest.mock('expo-network', () => mockWhole().network);
loadPages();

const ANNA_ID = '5f0c9b52-8a6b-4f3e-9d0f-2f6f3f0a1b01';
/** A page that another one covers is still there. */
const COVERED = { includeHiddenElements: true };
const PAGES = [
  { row: 'settings-language', address: '/settings/language', page: 'settings-language-page' },
  {
    row: 'settings-theme-text-size',
    address: '/settings/theme-text-size',
    page: 'settings-look-page',
  },
] as const;

beforeEach(async () => {
  followBack();
  await act(() => {
    scalePhone(1);
    choose({
      ...{ language: 'en', languageChosen: 'yes', languageUnsent: 'no' },
      ...{ theme: 'light', textSize: 'normal' },
    });
  });
});
afterEach(() => jest.restoreAllMocks());

/** The app of a member who is signed in, opened by its icon or by a link. */
async function open(link?: string) {
  const phone = await signInOn(new Phone(), ANNA_ID, undefined, { device_id: ANNA_ID });
  return { phone, app: await openApp(phone, link) };
}
/** As the profile row on Home leads there. */
async function openSettings() {
  const opened = await open();
  await act(() => router.push('/settings'));
  return opened;
}
const backOn = (page: string) => tap(within(screen.getByTestId(page)).getByTestId('back'));
/** What the member sees of a page that stands somewhere in the app, also below another one. */
const on = (page: string) => within(screen.getByTestId(page, COVERED));
const styleOf = (testID: string) =>
  StyleSheet.flatten(screen.getByTestId(testID, COVERED).props['style'] as object) as {
    readonly backgroundColor?: string;
    readonly fontSize?: number;
  };

describe('Settings', () => {
  it.each(PAGES)('$row opens its page, and Back leads the way back', async (one) => {
    const { app } = await openSettings();
    await press(one.row);
    expect(app.getPathname()).toBe(one.address);
    await backOn(one.page);
    expect(app.getPathname()).toBe('/settings');
    await backOn('settings');
    expect(app.getPathname()).toBe('/');
    expect(screen.getByTestId('home')).toBeOnTheScreen();
  });

  it.each(PAGES)("the phone's own Back leads the same way from $address", async (one) => {
    const { app } = await openSettings();
    await press(one.row);
    for (const address of ['/settings', '/']) {
      expect(await pressBack()).toBe(true);
      expect(app.getPathname()).toBe(address);
    }
    expect(await pressBack()).toBe(false);
  });

  it('a link opens it, and Back leads to Home, which stands under it', async () => {
    const { app } = await open('/settings');
    expect(app.getPathname()).toBe('/settings');
    await backOn('settings');
    expect(app.getPathname()).toBe('/');
    expect(screen.getByTestId('home')).toBeOnTheScreen();
  });

  it.each(PAGES)('$row opens one page, also for two slow taps', async (one) => {
    const { app } = await openSettings();
    const row = screen.getByTestId(one.row);
    await tap(row);
    // On a slow phone the page takes its time, and the row is still under the finger.
    await tap(row);
    expect(app.getPathname()).toBe(one.address);
    await act(() => router.back());
    expect(app.getPathname()).toBe('/settings');
  });
});

describe('a choice in Settings', () => {
  it('changes every open page at once, and a form that is open keeps every answer', async () => {
    const { app } = await open();
    const family = givenFamily('family-of-five');
    const filled = await act(() => fillForm(running.collection, running.places, family!));
    expect(filled).toBe('filled');
    await press('add-household');
    await press('review-head_name');
    // A word that is not even finished.
    await type('field-head_name', ' ಕ');
    const { value: typed } = screen.getByTestId('field-head_name').props as { value: string };
    const { answers, persons, place, atHome, page } = running.collection.state();
    const small = styleOf('field-head_name').fontSize ?? 0;

    await act(() => router.push('/settings/language'));
    await press('choice-kn');
    expect(on('settings-language-page').getByRole('header', { name: 'ಭಾಷೆ' })).toBeOnTheScreen();
    expect(on('home').getByTestId('add-household', COVERED)).toHaveAccessibleName('ಕುಟುಂಬ ಸೇರಿಸಿ');
    expect(on('step-household').getByTestId('next', COVERED)).toHaveAccessibleName(
      'ಪರಿಶೀಲನೆಗೆ ಹಿಂತಿರುಗಿ',
    );
    await backOn('settings-language-page');

    await act(() => router.push('/settings/theme-text-size'));
    await press('choice-dark');
    await press('choice-extraLarge');
    for (const one of ['settings-look-page', 'step-household', 'home']) {
      expect(styleOf(one).backgroundColor).toBe(colors.dark.background);
    }
    expect(styleOf('field-head_name').fontSize).toBeCloseTo(small * scale.extraLarge);
    await backOn('settings-look-page');

    expect(app.getPathname()).toBe('/household');
    expect(screen.getByTestId('field-head_name')).toHaveDisplayValue(typed);
    expect(running.collection.state()).toMatchObject({ answers, persons, place, atHome, page });
  });

  it('is the one that its page marks, in the words of the member', async () => {
    const marked = (page: string) =>
      within(screen.getByTestId(page))
        .getAllByRole('radio', { checked: true })
        .map(({ props }) => props['accessibilityLabel'] as string);
    await openSettings();
    await press('settings-theme-text-size');
    expect(marked('settings-look-page')).toEqual(['Light', 'Normal']);
    await press('choice-dark');
    await press('choice-large');
    expect(marked('settings-look-page')).toEqual(['Dark', 'Large']);
    await backOn('settings-look-page');
    await press('settings-language');
    expect(marked('settings-language-page')).toEqual(['English']);
    await press('choice-kn');
    expect(marked('settings-language-page')).toEqual(['ಕನ್ನಡ']);
    await backOn('settings-language-page');
    await press('settings-theme-text-size');
    expect(marked('settings-look-page')).toEqual(['ಗಾಢ ಬಣ್ಣ', 'ದೊಡ್ಡದು']);
  });

  it('in dark theme reaches the ground on which a page comes', async () => {
    await openSettings();
    await press('settings-theme-text-size');
    await press('choice-dark');
    const drawn = screen.container
      .queryAll(() => true)
      .map(({ props }) => StyleSheet.flatten(props['style'] as ViewStyle)?.backgroundColor);
    const dark: readonly unknown[] = [undefined, 'transparent', ...Object.values(colors.dark)];
    expect([...new Set(drawn)].filter((one) => !dark.includes(one))).toEqual([]);
  });

  it('is there at the next start', async () => {
    await openSettings();
    await press('settings-language');
    await press('choice-kn');
    await backOn('settings-language-page');
    await press('settings-theme-text-size');
    await press('choice-dark');
    await press('choice-large');
    expect(chosenOnPhone.read()).toMatchObject({
      ...{ language: 'kn', languageChosen: 'yes' },
      ...{ theme: 'dark', textSize: 'large' },
    });
  });

  it('says that the phone could not keep it, and is kept when that is tried again', async () => {
    await openSettings();
    await press('settings-theme-text-size');
    const refusing = chosenOnPhone.refuse();
    await press('choice-dark');
    expect(styleOf('settings-look-page').backgroundColor).toBe(colors.dark.background);
    const message = screen.getByTestId('not-kept');
    expect(message).toHaveTextContent(/Could not save the choice\./);
    refusing.mockRestore();
    expect(chosenOnPhone.read().theme).toBe('light');
    await tap(within(message).getByRole('button', { name: 'Try again' }));
    expect(screen.queryByTestId('not-kept')).toBeNull();
    expect(chosenOnPhone.read().theme).toBe('dark');
  });

  it('is shown on a sentence in Kannada, whatever the app speaks', async () => {
    await openSettings();
    await press('settings-theme-text-size');
    const sentence = within(screen.getByTestId('sample')).getByText('ನಮ್ಮ ಕುಟುಂಬದಲ್ಲಿ ಐದು ಜನ ಇದ್ದಾರೆ.');
    expect(sentence.props['accessibilityLanguage']).toBe('kn');
  });
});

describe('a language that is chosen in Settings', () => {
  /** The languages that the server was told. */
  const told = (phone: Phone) =>
    phone.sent.filter(({ route }) => route === '/v1/me/language').map(({ body }) => body);
  const settle = () => act(() => jest.advanceTimersByTimeAsync(50));

  it('is told to the server at once, and once', async () => {
    const { phone } = await openSettings();
    phone.replies = [{ language: 'kn' }];
    await press('settings-language');
    await press('choice-kn');
    await settle();
    expect(told(phone)).toEqual([{ language: 'kn' }]);
    await bringToFront();
    await settle();
    expect(told(phone)).toHaveLength(1);
  });

  it('is told at the next contact where there was no network, also after a restart', async () => {
    const { phone, app } = await openSettings();
    phone.replies = [new NoAnswer('out_of_reach'), new NoAnswer('too_slow'), { language: 'kn' }];
    await press('settings-language');
    await press('choice-kn');
    await settle();
    // The app speaks it all the same.
    expect(on('settings-language-page').getByRole('header', { name: 'ಭಾಷೆ' })).toBeOnTheScreen();
    await bringToFront();
    await settle();
    expect(told(phone)).toHaveLength(2);
    await app.unmount();
    expect(chosenOnPhone.read().languageUnsent).toBe('yes');
    await openApp(phone);
    await settle();
    expect(told(phone)).toEqual(Array(3).fill({ language: 'kn' }));
    await bringToFront();
    await settle();
    expect(told(phone)).toHaveLength(3);
  });

  it('asks the server nothing when it was the language before', async () => {
    const { phone } = await openSettings();
    await press('settings-language');
    await press('choice-en');
    await bringToFront();
    await settle();
    expect(told(phone)).toEqual([]);
  });
});
