import { act, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';

import { choose } from '@/dev/render';
import { Phone, sentCode, signedIn } from '@/dev/phone';
import { connect, loadPages, openApp, press, running, signInOn, type, user } from '@/dev/whole-app';
import { FakeConfirming } from '@/services/step-up/testing';

const mockWhole = () => jest.requireActual<typeof import('@/dev/whole-app')>('@/dev/whole-app');
jest.mock('@/services/auth', () => mockWhole().auth);
jest.mock('@/services/local-store', () => mockWhole().localStore);
jest.mock('@/services/collection/app-form', () => mockWhole().appForm);
jest.mock('@/services/places/app-places', () => mockWhole().appPlaces);
jest.mock('@/services/sending', () => mockWhole().sending);
jest.mock('expo-network', () => mockWhole().network);
loadPages('(dev)/_layout.tsx', '(dev)/step-up-probe.tsx');

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const PROMPT = 'Confirm that it is you';
const pass = (milliseconds: number) => act(() => jest.advanceTimersByTimeAsync(milliseconds));
const settle = () => pass(20);
const sheet = () => within(screen.getByTestId('risky-action'));
const taken = () => screen.queryByTestId(/^probe-taken-/);
/** Also behind another page: on a phone a sheet that is left open lies above every page. */
const isSheetOpen = () =>
  screen.queryByTestId('risky-action', { includeHiddenElements: true }) !== null;

/**
 * Anna's phone, whose secret the server holds since she has signed in there, at the page that tries
 * a confirmation. `tells` is what a driver would read in the phone's log.
 */
async function start({ hasLock = true, isRegistered = true } = {}) {
  const tells: string[] = [];
  jest.spyOn(console, 'info').mockImplementation((line: string) => void tells.push(line));
  const server = new FakeConfirming({ elapsed: () => performance.now() });
  const phone = await signInOn(new Phone(), 'anna');
  phone.ownLock.hasLock = hasLock;
  await openApp(phone, '/step-up-probe');
  if (isRegistered) {
    phone.confirming = server;
    server.signIn('anna', 'cca_anna_again');
    await signIn(phone, 'cca_anna_again');
    await act(() => router.navigate('/step-up-probe' as never));
  }
  await settle();
  return { phone, server, tells };
}
async function signIn(phone: Phone, token: string) {
  phone.replies = [sentCode, signedIn('anna', { access_token: token, access_expires_in: 43_200 })];
  await act(async () => {
    await running.auth.requestCode('0912345678');
    await running.auth.verifyCode('123456');
  });
  await settle();
}
/** Opens the sheet, chooses the reason and presses the button of the action. */
async function confirm() {
  await press('open-probe-sheet');
  await press('choice-test');
  await press('risky-action-confirm');
  await settle();
}
async function enter(pin: string) {
  for (const digit of pin) await user.press(screen.getByTestId(`pin-${digit}`));
  await settle();
}
/** On a phone without a screen lock Anna has chosen this one. */
const withPin = async () => {
  const world = await start({ hasLock: false });
  await act(() => running.lock.setPin('4071'));
  return world;
};

beforeEach(async () => {
  jest.useFakeTimers();
  await act(() => choose({ language: 'en', languageChosen: 'yes' }));
});
afterEach(() => jest.restoreAllMocks());

it('asks the phone to be unlocked, and only then sends the action with a proof', async () => {
  const { phone, server, tells } = await start();
  let answer: (answer: 'right') => void = () => undefined;
  phone.ownLock.answer = () => new Promise((given) => (answer = given));
  await confirm();
  expect(phone.ownLock.asked).toEqual([PROMPT]);
  expect(server.to('challenge')).toHaveLength(0);
  await act(async () => answer('right'));
  await settle();
  expect(server.done).toEqual(['{"reason":"test"}']);
  expect(taken()).toHaveTextContent('The server has taken the confirmation.');
  expect(isSheetOpen()).toBe(false);
  expect(tells).toContain('probe taken');
});

it('asks once more for the next action, although the places are open since the last', async () => {
  const { phone, server } = await start();
  await confirm();
  expect(running.lock.isOpen()).toBe(true);
  await confirm();
  expect(phone.ownLock.asked).toEqual([PROMPT, PROMPT]);
  expect(server.done).toHaveLength(2);
  expect(screen.getByTestId('probe-taken-2')).toBeOnTheScreen();
});

it('sends nothing when the member closes the question, or the phone does not unlock', async () => {
  const { phone, server } = await start();
  phone.ownLock.answer = () => Promise.resolve('left');
  await confirm();
  // The reasons and the button are there again, with nothing said: the member knows what they did.
  expect(sheet().getByTestId('risky-action-confirm')).toBeOnTheScreen();
  phone.ownLock.answer = () => Promise.resolve('failed');
  await press('risky-action-confirm');
  await settle();
  expect(sheet().getByTestId('not-confirmed')).toHaveTextContent(/did not unlock/);
  expect(server.requests.filter(({ route }) => !route.startsWith('PUT'))).toEqual([]);
  phone.ownLock.answer = () => Promise.resolve('right');
  await press('confirm-again');
  await settle();
  expect(server.done).toHaveLength(1);
});

it('asks for the PIN in the sheet, and with a wrong one no request leaves the phone', async () => {
  const { phone, server } = await withPin();
  await confirm();
  expect(phone.ownLock.asked).toEqual([]);
  expect(sheet().getByText('To confirm, enter the PIN of this app')).toBeOnTheScreen();
  // What will change stays in sight, and the button makes way.
  expect(sheet().getByText('Nothing changes. This is a test.')).toBeOnTheScreen();
  expect(sheet().queryByTestId('risky-action-confirm')).toBeNull();
  const asked = server.requests.length;
  await enter('9999');
  expect(sheet().getByText('That PIN is not right. Please try again.')).toBeOnTheScreen();
  expect(server.requests).toHaveLength(asked);
  await enter('4071');
  expect(server.done).toEqual(['{"reason":"test"}']);
  expect(taken()).toBeOnTheScreen();
});

it('says in the sheet what helps after ten wrong tries, and leads there', async () => {
  const { server } = await withPin();
  for (let at = 0; at < 10; at += 1) {
    const said = await act(() => running.lock.checkPin('9999'));
    if (typeof said === 'object') await pass(said.waitSeconds * SECOND);
  }
  const asked = server.requests.length;
  await confirm();
  expect(sheet().getByTestId('pin-code-needed')).toHaveTextContent(
    /^The PIN was wrong ten times\./,
  );
  await press('confirm-with-code');
  expect(isSheetOpen()).toBe(false);
  expect(screen.getByTestId('mobile')).toBeOnTheScreen();
  expect(server.requests).toHaveLength(asked);
});

it('leads to Set PIN where there is neither a screen lock nor a PIN', async () => {
  const { server } = await start({ hasLock: false });
  await confirm();
  expect(sheet().getByTestId('not-confirmed')).toHaveTextContent(/Set a PIN for this app first/);
  await press('confirm-set_pin');
  await settle();
  expect(screen.getByTestId('set-pin')).toBeOnTheScreen();
  expect(isSheetOpen()).toBe(false);
  expect(server.done).toEqual([]);
});

it('says without a network that it needs one, and asks nobody for anything', async () => {
  const { phone, server } = await start();
  await connect(false);
  const asked = server.requests.length;
  await confirm();
  expect(sheet().getByTestId('not-confirmed')).toHaveTextContent(
    'There is no network, and this needs it.',
  );
  expect(phone.ownLock.asked).toEqual([]);
  expect(server.requests).toHaveLength(asked);
  await connect(true);
  await press('confirm-again');
  await settle();
  expect(server.done).toHaveLength(1);
});

it('first asks for a sign-in with a code where the time to register was over', async () => {
  const { phone, server } = await start({ isRegistered: false });
  phone.confirming = server;
  server.signIn('anna', 'cca_anna');
  await signIn(phone, 'cca_anna');
  server.arriving = () => {
    throw new TypeError('Network request failed');
  };
  await signIn(phone, 'cca_anna_2');
  await pass(11 * MINUTE);
  server.arriving = () => undefined;
  server.sessions.set('cca_anna_2', 'anna');
  await confirm();
  expect(sheet().getByTestId('not-confirmed')).toHaveTextContent(/Sign in again with a code first/);
  expect(phone.ownLock.asked).toEqual([]);
  await press('confirm-sign_in');
  expect(screen.getByTestId('mobile')).toBeOnTheScreen();
  expect(isSheetOpen()).toBe(false);
  server.signIn('anna', 'cca_anna_3');
  phone.replies = [sentCode, signedIn('anna', { access_token: 'cca_anna_3' })];
  await press('send-code');
  await type('otp-code', '123456');
  await press('check-code');
  await settle();
  // Back at the page of the action, where it goes now.
  expect(screen.getByTestId('step-up-probe')).toBeOnTheScreen();
  await confirm();
  expect(server.done).toHaveLength(1);
});

it('is done once when the answer was lost, with no second unlock', async () => {
  const { phone, server } = await start();
  server.leaving = ({ route }) => {
    if (route.endsWith('probe')) throw new TypeError('Network request failed');
  };
  await confirm();
  expect(sheet().getByTestId('not-confirmed')).toHaveTextContent(/It is never done twice\.$/);
  server.leaving = () => undefined;
  // It was done, though nobody knows, so nothing here may say that nothing has changed.
  await connect(false);
  await press('confirm-again');
  await settle();
  expect(sheet().getByTestId('not-confirmed')).toHaveTextContent(/^There is no network/);
  expect(sheet().getByTestId('not-confirmed')).not.toHaveTextContent(/changed/);
  await connect(true);
  await press('confirm-again');
  await settle();
  expect(taken()).toBeOnTheScreen();
  expect(server.done).toHaveLength(1);
  expect(phone.ownLock.asked).toHaveLength(1);
});

it('says nothing in a sheet that was closed meanwhile', async () => {
  const { phone, server } = await start();
  let answer: (answer: 'right') => void = () => undefined;
  phone.ownLock.answer = () => new Promise((given) => (answer = given));
  await confirm();
  await press('close');
  await act(async () => answer('right'));
  await settle();
  expect(server.done).toEqual([]);
  expect(taken()).toBeNull();
  // Opened again, it begins anew.
  await press('open-probe-sheet');
  expect(sheet().getByTestId('risky-action-confirm')).toBeOnTheScreen();
});
