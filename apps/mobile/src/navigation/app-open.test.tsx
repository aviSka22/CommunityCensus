import { act, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { ANNA as MOBILE, Phone, sentCode, signedIn } from '@/dev/phone';
import { choose } from '@/dev/render';
import { loadPages, openApp, press, signInOn, type } from '@/dev/whole-app';
import { createAppOpen } from '@/services/app-open/app-open';
import { ANNA } from '@/services/record-store/testing';

const mockWhole = () => jest.requireActual<typeof import('@/dev/whole-app')>('@/dev/whole-app');
jest.mock('@/services/auth', () => mockWhole().auth);
jest.mock('@/services/local-store', () => mockWhole().localStore);
jest.mock('@/services/collection/app-form', () => mockWhole().appForm);
jest.mock('@/services/places/app-places', () => mockWhole().appPlaces);
jest.mock('@/services/sending', () => mockWhole().sending);
jest.mock('expo-network', () => mockWhole().network);

/** On a phone that is slow to count, Home stands for a while without its figure. */
let mockIsSlow = false;
let mockGiveCount = (): void => undefined;
jest.mock('@/services/entries', () => {
  const { useState } = jest.requireActual<typeof import('react')>('react');
  const real = jest.requireActual<typeof import('@/services/entries')>('@/services/entries');
  return {
    ...real,
    useEntries(look: Parameters<typeof real.useEntries>[0]) {
      const counted = real.useEntries(look);
      const [isWaiting, setWaiting] = useState(mockIsSlow);
      mockGiveCount = () => setWaiting(false);
      return isWaiting ? { state: 'loading', readAgain: counted.readAgain } : counted;
    },
  };
});

let mockOpen: ReturnType<typeof createAppOpen>;
jest.mock('@/services/app-open', () => ({
  appOpen: { drawn: () => mockOpen.drawn(), passOver: () => mockOpen.passOver() },
}));
loadPages('(dev)/gallery/index.tsx');

let kept = '';
const hasCount = () => screen.queryByText('No families yet') !== null;
const ON_THIS = { device_id: ANNA };
const signedInPhone = () => signInOn(new Phone(), ANNA, MOBILE, ON_THIS);

beforeEach(async () => {
  kept = '';
  mockIsSlow = false;
  mockOpen = createAppOpen({
    sinceStart: () => 1234,
    kept: { read: () => kept, write: (text) => void (kept = text) },
  });
  await act(() => choose({ language: 'en', languageChosen: 'yes' }));
});
const wait = () => act(() => jest.advanceTimersByTimeAsync(1000));

/** Home, with its count: only then has the app opened for a member. */
async function untilHome() {
  while (!hasCount()) await wait();
  await wait();
}

it('is timed when the app opens on Home, and only then', async () => {
  const phone = await signedInPhone();
  expect(kept).toBe('');
  await openApp(phone);
  await untilHome();
  expect(kept).toBe('[1234]');
  await act(() => router.navigate('/gallery'));
  await act(() => router.back());
  await untilHome();
  expect(kept).toBe('[1234]');
});

it('is not over before Home says how many families there are', async () => {
  mockIsSlow = true;
  await openApp(await signedInPhone());
  await wait();
  expect(screen.getByTestId('home')).toBeOnTheScreen();
  expect(kept).toBe('');
  await act(() => mockGiveCount());
  await untilHome();
  expect(kept).toBe('[1234]');
});

it('is not timed when a link opened another page first', async () => {
  await openApp(await signedInPhone(), '/gallery');
  expect(screen.queryByTestId('home')).toBeNull();
  await act(() => router.navigate('/'));
  await untilHome();
  expect(kept).toBe('');
});

it('is not timed when the member signs in first', async () => {
  const phone = new Phone();
  await openApp(phone);
  expect(screen.getByTestId('welcome')).toBeOnTheScreen();
  await press('continue');
  phone.replies = [sentCode, signedIn(ANNA, ON_THIS)];
  await type('mobile-number', MOBILE);
  await press('send-code');
  await type('otp-code', '123456');
  await press('check-code');
  await untilHome();
  expect(kept).toBe('');
});

it('is not timed when the first gate was closed', async () => {
  const phone = await signedInPhone();
  phone.silent = /^dbkey/;
  await openApp(phone);
  expect(screen.getByTestId('encryption-gate')).toBeOnTheScreen();
  phone.silent = null;
  await press('retry');
  await untilHome();
  expect(kept).toBe('');
});
