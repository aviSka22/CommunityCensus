import { act, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { ANNA as MOBILE, BELA, Phone, sentCode, signedIn } from '@/dev/phone';
import { choose } from '@/dev/render';
import { loadPages, openApp, press, signInOn, type, user } from '@/dev/whole-app';
import { appOpen } from '@/services/app-open';
import { ANNA } from '@/services/record-store/testing';

const mockWhole = () => jest.requireActual<typeof import('@/dev/whole-app')>('@/dev/whole-app');
jest.mock('@/services/auth', () => mockWhole().auth);
jest.mock('@/services/local-store', () => mockWhole().localStore);
jest.mock('@/services/collection/app-form', () => mockWhole().appForm);
jest.mock('@/services/places/app-places', () => mockWhole().appPlaces);
jest.mock('@/services/sending', () => mockWhole().sending);
jest.mock('expo-network', () => mockWhole().network);

const mockHidden = jest.fn().mockResolvedValue(undefined);
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: () => Promise.resolve(true),
  hideAsync: () => mockHidden() as Promise<void>,
}));
const mockIsDue = jest.fn<Promise<boolean>, []>();
jest.mock('./update-notice', () => {
  const { MainButton } = jest.requireActual<
    typeof import('@/design-system/components/actions/buttons')
  >('@/design-system/components/actions/buttons');
  const Screen = ({ onContinue }: { readonly onContinue: () => void }) => (
    <MainButton words="common.next" onPress={onContinue} testID="update-notice" />
  );
  return { UPDATE_NOTICE: { isDue: () => mockIsDue(), Screen } };
});
loadPages();

const BELA_ID = '8e4d2c71-3b5a-4c6d-8e9f-0a1b2c3d4e02';
const signedInPhone = () => signInOn(new Phone(), ANNA, undefined, { device_id: ANNA });
const notice = () => screen.queryByTestId('update-notice');
const home = () => screen.queryByTestId('home');

beforeEach(async () => {
  mockIsDue.mockReset().mockResolvedValue(true);
  mockHidden.mockClear();
  await act(() => choose({ language: 'en', languageChosen: 'yes' }));
});
afterEach(() => jest.restoreAllMocks());

it('an update that is due is said before the tabs, once, and leads on to Home', async () => {
  const passedOver = jest.spyOn(appOpen, 'passOver');
  const app = await openApp(await signedInPhone());
  expect(notice()).toBeOnTheScreen();
  expect(home()).toBeNull();
  // The time that a member reads is not the time that the app takes to open.
  expect(passedOver).toHaveBeenCalled();
  await press('update-notice');
  expect(home()).toBeOnTheScreen();
  expect(app.getPathname()).toBe('/');
  expect(router.canGoBack()).toBe(false);
  expect(mockIsDue).toHaveBeenCalledTimes(1);
});

it('the page that a link asked for opens after it', async () => {
  const app = await openApp(await signedInPhone(), '/announcements');
  await press('update-notice');
  expect(app.getPathname()).toBe('/announcements');
});

it.each([
  ['nothing is due', () => Promise.resolve(false)],
  ['the notes of the phone cannot be read', () => Promise.reject(new Error('no answer'))],
])('nobody is stopped when %s', async (_, answer) => {
  mockIsDue.mockImplementation(answer);
  await openApp(await signedInPhone());
  expect(notice()).toBeNull();
  expect(home()).toBeOnTheScreen();
});

it('the picture of the start stays until the notes are read', async () => {
  let answer: (isDue: boolean) => void = () => undefined;
  mockIsDue.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  await openApp(await signedInPhone());
  expect(notice()).toBeNull();
  expect(home()).toBeNull();
  expect(mockHidden).not.toHaveBeenCalled();
  await act(() => answer(false));
  expect(home()).toBeOnTheScreen();
  expect(mockHidden).toHaveBeenCalled();
});

it('a first sign-in leads Home, with nothing looked up on the way', async () => {
  const phone = new Phone();
  await openApp(phone);
  await press('continue');
  phone.replies = [sentCode, signedIn(ANNA, { device_id: ANNA })];
  await type('mobile-number', MOBILE);
  await press('send-code');
  await type('otp-code', '123456');
  await press('check-code');
  expect(home()).toBeOnTheScreen();
  expect(mockIsDue).not.toHaveBeenCalled();
});

it('nothing is looked up at a closed first gate, and a member who carries on is told', async () => {
  const phone = await signedInPhone();
  phone.silent = /^dbkey/;
  await openApp(phone);
  expect(screen.getByTestId('encryption-gate')).toBeOnTheScreen();
  expect(mockIsDue).not.toHaveBeenCalled();
  phone.silent = null;
  await press('retry');
  await act(() => jest.advanceTimersByTimeAsync(100));
  expect(notice()).toBeOnTheScreen();
});

it('no page closes for it while the app runs, also when another member signs in', async () => {
  mockIsDue.mockResolvedValue(false);
  const phone = await signedInPhone();
  const app = await openApp(phone);
  mockIsDue.mockResolvedValue(true);
  await act(() => router.navigate('/mobile'));
  phone.replies = [sentCode, signedIn(BELA_ID, { device_id: ANNA })];
  await user.clear(screen.getByTestId('mobile-number'));
  await type('mobile-number', BELA);
  await press('send-code');
  await type('otp-code', '123456');
  await press('check-code');
  expect(app.getPathname()).toBe('/');
  expect(home()).toBeOnTheScreen();
  expect(notice()).toBeNull();
  expect(mockIsDue).toHaveBeenCalledTimes(1);
});
