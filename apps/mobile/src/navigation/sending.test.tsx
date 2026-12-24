import { act, screen, within } from '@testing-library/react-native';

import { BELA, Phone, refusal, sentCode, signedIn } from '@/dev/phone';
import { choose } from '@/dev/render';
import {
  bringToFront,
  connect,
  loadPages,
  openApp,
  press,
  running,
  signInOn,
  tap,
  type,
  user,
} from '@/dev/whole-app';
import { ANNA, BINA, saveAny } from '@/services/record-store/testing';
import { FakeServer } from '@/services/sync/testing';

const mockWhole = () => jest.requireActual<typeof import('@/dev/whole-app')>('@/dev/whole-app');
jest.mock('@/services/auth', () => mockWhole().auth);
jest.mock('@/services/local-store', () => mockWhole().localStore);
jest.mock('@/services/collection/app-form', () => mockWhole().appForm);
jest.mock('@/services/places/app-places', () => mockWhole().appPlaces);
jest.mock('@/services/sending', () => mockWhole().sending);
jest.mock('expo-network', () => mockWhole().network);
loadPages();

/** A phone where Anna is signed in, and a server that knows her. */
async function phoneAndServer() {
  const phone = await signInOn(new Phone(), ANNA, undefined, { device_id: ANNA });
  const server = new FakeServer();
  for (const member of [ANNA, BINA]) {
    server.sessions.set(`cca_${member}`, member);
    server.credentials.set(`ccu_${member}`, member);
  }
  return { phone, server };
}
/** Home, with this many households that were saved where there was no network. */
async function homeWith(count: number) {
  const { phone, server } = await phoneAndServer();
  const app = await openApp(phone, '/', server.keys);
  await save(count);
  await settle();
  phone.census = server;
  return { phone, server, app };
}
const records = () => {
  const store = running.store.records();
  if (store === null) throw new Error('No store is open.');
  return store;
};
const save = (count: number) =>
  act(async () => {
    for (let one = 0; one < count; one += 1) await saveAny(records());
  });
/** Until a run that was started is over. */
const settle = () =>
  act(async () => {
    do await jest.advanceTimersByTimeAsync(20);
    while (running.engine.status().isRunning);
  });
const status = () => screen.getByTestId('sync-status');
const count = () => screen.getByTestId('home-count');
/** An icon says nothing to a screen reader: the words beside it do. */
const HIDDEN = { includeHiddenElements: true };
/** The button in the message on Home. */
const pressIn = (name: string) => tap(within(status()).getByRole('button', { name }));
async function signInAs(phone: Phone, given: object) {
  phone.replies = [sentCode, given];
  await press('send-code');
  await type('otp-code', '123456');
  await press('check-code');
}

beforeEach(() => act(() => choose({ language: 'en', languageChosen: 'yes' })));

describe('Home', () => {
  it('says how many families are not yet sent, and Sync now sends them', async () => {
    const { server } = await homeWith(3);
    await connect(false);
    expect(status()).toHaveTextContent('3 families not yet sent');
    await connect(true);
    await press('sync-now');
    await settle();
    expect(status()).toHaveTextContent('All sent');
    expect(within(status()).getByTestId('icon-sent', HIDDEN)).toBeOnTheScreen();
    expect(count()).toHaveTextContent('3 families on this phone');
    expect(server.stored.size).toBe(3);
    expect(await records().countWaiting()).toBe(0);
  });

  it('never calls families sent that are in a file that was set aside', async () => {
    const { phone, server, app } = await homeWith(2);
    await app.unmount();
    // At the next start the key store has lost the key of the file (PA-47).
    phone.keys.delete(`dbkey.${ANNA}`);
    await openApp(phone, '/', server.keys);
    await press('carry-on');
    await settle();
    // Nothing is in the new file yet, and yet this is no phone without a family.
    expect(count()).toHaveTextContent('2 families on this phone');
    expect(status()).toHaveTextContent('2 families not yet sent');
    await save(1);
    await settle();
    expect(server.stored.size).toBe(1);
    expect(count()).toHaveTextContent('3 families on this phone');
    expect(status()).toHaveTextContent('2 families not yet sent');
    // One that waits in the new file is counted once, beside them.
    phone.census = null;
    await connect(false);
    await save(1);
    await settle();
    expect(count()).toHaveTextContent('4 families on this phone');
    expect(status()).toHaveTextContent('3 families not yet sent');
  });

  it('calls them sent by itself, once that file opens again and they have gone', async () => {
    const { phone, server, app } = await homeWith(2);
    await app.unmount();
    const [name, key] = [`dbkey.${ANNA}`, phone.keys.get(`dbkey.${ANNA}`) ?? ''];
    phone.keys.delete(name);
    const next = await openApp(phone, '/', server.keys);
    await press('carry-on');
    await save(1);
    await settle();
    expect(status()).toHaveTextContent('2 families not yet sent');
    await next.unmount();
    phone.keys.set(name, key);
    let answer = (): void => undefined;
    server.arriving = () => new Promise((resolve) => (answer = resolve));
    await openApp(phone, '/', server.keys);
    expect(status()).toHaveTextContent('2 families not yet sent');
    await act(async () => answer());
    await settle();
    expect(server.stored.size).toBe(3);
    expect(status()).toHaveTextContent('All sent');
  });

  it('has neither the line nor the button while there is no family', async () => {
    await homeWith(0);
    expect(screen.getByText('No families yet')).toBeOnTheScreen();
    expect(screen.queryByTestId('sync-status')).toBeNull();
    expect(screen.queryByTestId('sync-now')).toBeNull();
  });

  it('says that it is sending, and takes no second press meanwhile', async () => {
    const { server } = await homeWith(1);
    let answer = (): void => undefined;
    server.arriving = () => new Promise((resolve) => (answer = resolve));
    await press('sync-now');
    expect(status()).toHaveTextContent('Sending now');
    const button = screen.getByTestId('sync-now');
    expect(button).toBeBusy();
    expect(button).toBeDisabled();
    await press('sync-now');
    // Collection goes on beside it.
    expect(screen.getByTestId('add-household')).toBeEnabled();
    await act(async () => answer());
    await settle();
    expect(status()).toHaveTextContent('All sent');
    expect(server.requests).toHaveLength(1);
  });

  it('says without a network that sending needs it, and goes on collecting', async () => {
    const { server } = await homeWith(1);
    await connect(false);
    expect(screen.getByTestId('state-offline')).toHaveTextContent(
      'No network. You can keep adding families.',
    );
    // That the last try came to nothing is no news here.
    expect(status()).toHaveTextContent('1 family not yet sent');
    expect(screen.getByTestId('sync-now')).toBeDisabled();
    expect(screen.getByTestId('sync-now')).toHaveAccessibleName('Sync now needs network');
    await press('sync-now');
    expect(server.requests).toEqual([]);
    expect(screen.getByTestId('add-household')).toBeEnabled();
  });

  it('says that it could not send and that nothing is lost, and tries again', async () => {
    const { server } = await homeWith(2);
    server.status = 502;
    await press('sync-now');
    await settle();
    expect(status()).toHaveTextContent(
      /^Could not send\.Your families are safe on this phone\.Try again$/,
    );
    server.status = 200;
    await pressIn('Try again');
    await settle();
    expect(status()).toHaveTextContent('All sent');
    expect(server.stored.size).toBe(2);
  });

  it('says the same where the server put every family off', async () => {
    const { server } = await homeWith(1);
    server.instead = () => ({ answer: 'try_later', reason: 'busy' });
    await press('sync-now');
    await settle();
    expect(status()).toHaveTextContent(/^Could not send\./);
  });

  it('counts the families of a member who was switched off as sent', async () => {
    const { server } = await homeWith(1);
    server.refused.set(ANNA, [403, 'member_switched_off']);
    await press('sync-now');
    await settle();
    expect(status()).toHaveTextContent('All sent');
    expect(server.requests.map(({ on }) => on)).toEqual([`cca_${ANNA}`, `ccu_${ANNA}`]);
    expect(await records().countByState()).toMatchObject({ saved: 0, held: 1 });
  });

  it('asks for a new sign-in where the session is over, and sends all the same', async () => {
    const { phone, server, app } = await homeWith(1);
    server.sessions.delete(`cca_${ANNA}`);
    phone.replies = [refusal(401, 'session_expired')];
    await press('sync-now');
    await settle();
    expect(server.requests.map(({ on }) => on)).toEqual([`cca_${ANNA}`, `ccu_${ANNA}`]);
    expect(await records().countByState()).toMatchObject({ saved: 0, held: 1 });
    // Until then the server holds them, so it is said. Nothing waits for it.
    expect(status()).toHaveTextContent(/^Sign in again to send/);
    expect(screen.getByTestId('add-household')).toBeEnabled();
    await save(1);
    await settle();
    expect(server.stored.size).toBe(2);

    await pressIn('Sign in again');
    expect(app.getPathname()).toBe('/mobile');
    server.sessions.set('cca_again', ANNA);
    await signInAs(phone, signedIn(ANNA, { device_id: ANNA, access_token: 'cca_again' }));
    await settle();
    expect(app.getPathname()).toBe('/');
    expect(status()).toHaveTextContent('All sent');
    await save(1);
    await settle();
    expect(status()).toHaveTextContent('All sent');
    expect(server.requests.map(({ on }) => on).slice(2)).toEqual([`ccu_${ANNA}`, 'cca_again']);
    expect(await records().countByState()).toMatchObject({ saved: 0, held: 2, received: 1 });
  });
});

it('is right too for whoever signs in again while their families are on the way', async () => {
  const { phone, server } = await homeWith(1);
  let answer = (): void => undefined;
  server.arriving = () => new Promise((resolve) => (answer = resolve));
  await press('sync-now');
  await press('sign-in-again');
  await signInAs(phone, signedIn(ANNA, { device_id: ANNA, access_token: 'cca_again' }));
  expect(status()).toHaveTextContent('Sending now');
  await act(async () => answer());
  await settle();
  expect(status()).toHaveTextContent('All sent');
  expect(server.requests).toHaveLength(1);
});

describe('without a press', () => {
  it('what waits is sent when the app is opened, brought to the front, or a family saved', async () => {
    const { phone, app } = await homeWith(1);
    await app.unmount();
    await act(() => openApp(phone, '/', (phone.census as FakeServer).keys));
    await settle();
    expect(status()).toHaveTextContent('All sent');
    await save(1);
    await settle();
    expect(count()).toHaveTextContent('2 families on this phone');
    expect(status()).toHaveTextContent('All sent');

    const server = phone.census as FakeServer;
    server.status = 502;
    await save(1);
    await settle();
    expect(status()).toHaveTextContent(/^Could not send\./);
    server.status = 200;
    await bringToFront();
    await settle();
    expect(status()).toHaveTextContent('All sent');
    expect(server.stored.size).toBe(3);
  });
});

describe('a second member on the same phone', () => {
  async function signInBina(phone: Phone) {
    await press('sign-in-again');
    await user.clear(screen.getByTestId('mobile-number'));
    await type('mobile-number', BELA);
    await signInAs(phone, signedIn(BINA, { device_id: BINA }));
    await settle();
  }

  it('is shown nothing of how it went for the first, and sends in their own name', async () => {
    const { phone, server } = await homeWith(1);
    server.status = 502;
    await press('sync-now');
    await settle();
    expect(status()).toHaveTextContent(/^Could not send\./);
    await signInBina(phone);
    expect(screen.getByText('No families yet')).toBeOnTheScreen();
    server.status = 200;
    await save(1);
    await settle();
    expect(count()).toHaveTextContent('1 family on this phone');
    expect(status()).toHaveTextContent('All sent');
    // The household of the first goes after it, on her credential and never in the name of Bina.
    const last = server.requests.slice(-2).map(({ on, items }) => [on, items.length]);
    expect(last).toEqual([
      [`cca_${BINA}`, 1],
      [`ccu_${ANNA}`, 1],
    ]);
    expect(server.stored.size).toBe(2);
  });

  it('is shown no count of the first, however late it comes', async () => {
    const { phone } = await homeWith(1);
    const ofAnna = await records().countByState();
    let arrive = (): void => undefined;
    const late = new Promise<void>((resolve) => (arrive = resolve));
    jest.spyOn(records(), 'countByState').mockImplementation(() => late.then(() => ofAnna));
    await save(1);
    await signInBina(phone);
    expect(screen.getByText('No families yet')).toBeOnTheScreen();
    await act(async () => arrive());
    expect(screen.getByText('No families yet')).toBeOnTheScreen();
  });
});
