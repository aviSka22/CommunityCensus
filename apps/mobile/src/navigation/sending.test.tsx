import { act, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';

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
import { ANNA, BINA, finalOf, openStoreOn, rowsOf, saveAny } from '@/services/record-store/testing';
import { FakeServer } from '@/services/sync/testing';

const mockWhole = () => jest.requireActual<typeof import('@/dev/whole-app')>('@/dev/whole-app');
jest.mock('@/services/auth', () => mockWhole().auth);
jest.mock('@/services/local-store', () => mockWhole().localStore);
jest.mock('@/services/collection/app-form', () => mockWhole().appForm);
jest.mock('@/services/places/app-places', () => mockWhole().appPlaces);
jest.mock('@/services/sending', () => mockWhole().sending);
jest.mock('expo-network', () => mockWhole().network);
loadPages();

/** Half a minute after the time that the server signs. */
const NOW = Date.parse('2027-03-08T06:13:19Z');
const HALF_A_DAY = 12 * 60 * 60;

/** A phone where Anna is signed in, and a server that knows her. */
async function phoneAndServer() {
  const session = { device_id: ANNA, access_expires_in: HALF_A_DAY };
  const phone = await signInOn(new Phone(), ANNA, undefined, session);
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
/** What Home says. A page that covers it leaves it standing below. */
const HIDDEN = { includeHiddenElements: true };
const onHome = (testID: string) => screen.getByTestId(testID, HIDDEN);
const waits = () => onHome('sync-status');
const own = () => onHome('home-count');
const THANKS = 'Thank you. You have added';

/** From the line on Home to Sync details, and what stands there. */
const openDetails = () => press('sync-status');
const state = () => screen.getByTestId('sync-state');
const why = () => screen.getByTestId(/^why-/);
const rows = () => screen.queryAllByTestId(/^waiting-/);
const goBack = () => act(() => router.back());

/** As the banner on Home does, where there is no reason for one. */
const signInAgain = () => act(() => router.navigate('/mobile'));
async function signInAs(phone: Phone, given: object) {
  phone.replies = [sentCode, given];
  await press('send-code');
  await type('otp-code', '123456');
  await press('check-code');
}

beforeEach(async () => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
  await act(() => choose({ language: 'en', languageChosen: 'yes' }));
});

describe('Home and Sync details', () => {
  it('say how many families are not yet sent, and Sync now sends them', async () => {
    const { server } = await homeWith(3);
    expect(waits()).toHaveTextContent('3 families not yet sent');
    await openDetails();
    expect(state()).toHaveTextContent('3 families not yet sent');
    expect(screen.getByTestId('last-sync')).toHaveTextContent('Nothing has been sent yet');
    expect(rows()).toHaveLength(3);
    await press('sync-now');
    await settle();
    expect(state()).toHaveTextContent('All sent');
    expect(rows()).toEqual([]);
    // In the server's own time, which it signed.
    expect(screen.getByTestId('last-sync')).toHaveTextContent('Last sync: 8 Mar 2027, 11:42 AM');
    await goBack();
    expect(waits()).toHaveTextContent('All sentLast sync: 8 Mar 2027, 11:42 AM');
    expect(within(waits()).getByTestId('icon-sent', HIDDEN)).toBeOnTheScreen();
    expect(own()).toHaveTextContent(`${THANKS} 3 families.`);
    expect(server.stored.size).toBe(3);
    expect(await records().countWaiting()).toBe(0);
  });

  it('agree with the phone after each save, restart, change and sync', async () => {
    const { phone, server, app } = await homeWith(3);
    phone.census = null;
    /** What has no receipt, counted by hand in the rows of the phone. */
    const unproven = async () => {
      const { member } = await openStoreOn(phone.disk);
      const { records: all, receipts } = await rowsOf(member);
      await member.database.close();
      const proven = new Set(receipts.map(({ record_id }) => record_id));
      return all.filter(({ id }) => !proven.has(id)).map(({ id }) => String(id));
    };
    const both = async () => {
      const waiting = (await unproven()).length;
      const words = waiting === 0 ? 'All sent' : `${waiting} families not yet sent`;
      expect(waits()).toHaveTextContent(new RegExp(`^${words}`));
      return waiting;
    };
    expect(await both()).toBe(3);

    await app.unmount();
    await openApp(phone, '/', server.keys);
    await settle();
    expect(await both()).toBe(3);

    // While it is being changed it is not sent, and it waits like the others.
    const [first = ''] = await unproven();
    await act(() => records().openChangeDraft(first));
    expect(await both()).toBe(3);
    await openDetails();
    expect(rows()).toHaveLength(3);
    expect(rows()[0]).toHaveTextContent(/You are changing it\. It is sent once you save\./);
    await goBack();
    await act(() => records().save(first, finalOf({ head_name: 'Synthetika' })));
    await settle();
    expect(await both()).toBe(3);

    phone.census = server;
    await openDetails();
    await press('sync-now');
    await settle();
    await goBack();
    expect(await both()).toBe(0);
    expect(server.stored.get(first)?.rev).toBe(2);
  });

  it('never call families sent that are in a file that was set aside', async () => {
    const { phone, server, app } = await homeWith(2);
    await app.unmount();
    // At the next start the key store has lost the key of the file (PA-47).
    phone.keys.delete(`dbkey.${ANNA}`);
    await openApp(phone, '/', server.keys);
    await press('carry-on');
    await settle();
    // Nothing is in the new file yet, and yet this is no phone without a family.
    expect(own()).toHaveTextContent(`${THANKS} 2 families.`);
    expect(waits()).toHaveTextContent(/^2 families not yet sent/);
    await save(1);
    await settle();
    expect(server.stored.size).toBe(1);
    expect(own()).toHaveTextContent(`${THANKS} 3 families.`);
    expect(waits()).toHaveTextContent(/^2 families not yet sent/);
    // One that waits in the new file is counted once, beside them.
    phone.census = null;
    await connect(false);
    await save(1);
    await settle();
    expect(own()).toHaveTextContent(`${THANKS} 4 families.`);
    expect(waits()).toHaveTextContent(/^3 families not yet sent/);
    await openDetails();
    expect(rows()).toHaveLength(1);
    expect(screen.getByTestId('kept-waiting')).toHaveTextContent(/^2 of them are in earlier work/);
  });

  it('call them sent by themselves, once that file opens again and they have gone', async () => {
    const { phone, server, app } = await homeWith(2);
    await app.unmount();
    const [name, key] = [`dbkey.${ANNA}`, phone.keys.get(`dbkey.${ANNA}`) ?? ''];
    phone.keys.delete(name);
    const next = await openApp(phone, '/', server.keys);
    await press('carry-on');
    await save(1);
    await settle();
    expect(waits()).toHaveTextContent(/^2 families not yet sent/);
    await next.unmount();
    phone.keys.set(name, key);
    let answer = (): void => undefined;
    server.arriving = () => new Promise((resolve) => (answer = resolve));
    await openApp(phone, '/', server.keys);
    expect(waits()).toHaveTextContent(/^2 families not yet sent/);
    await openDetails();
    expect(screen.getByTestId('kept-waiting')).toHaveTextContent(/^2 of them are in earlier work/);
    await act(async () => answer());
    await settle();
    expect(server.stored.size).toBe(3);
    expect(state()).toHaveTextContent('All sent');
    expect(screen.queryByTestId('kept-waiting')).toBeNull();
    expect(waits()).toHaveTextContent(/^All sent/);
  });

  it('have no line of it while there is no family', async () => {
    await homeWith(0);
    expect(screen.getByText('No families yet')).toBeOnTheScreen();
    expect(screen.queryByTestId('sync-status')).toBeNull();
  });

  it('say that it is sending, and take no second press meanwhile', async () => {
    const { server } = await homeWith(1);
    let answer = (): void => undefined;
    server.arriving = () => new Promise((resolve) => (answer = resolve));
    await openDetails();
    await press('sync-now');
    expect(state()).toHaveTextContent('Sending now');
    expect(waits()).toHaveTextContent('Sending now');
    const button = screen.getByTestId('sync-now');
    expect(button).toBeBusy();
    expect(button).toBeDisabled();
    await press('sync-now');
    // Collection goes on beside it.
    await goBack();
    expect(screen.getByTestId('add-household')).toBeEnabled();
    await act(async () => answer());
    await settle();
    expect(waits()).toHaveTextContent(/^All sent/);
    expect(server.requests).toHaveLength(1);
  });

  it('say without a network that they are sent when there is one, and go on collecting', async () => {
    const { server } = await homeWith(1);
    await connect(false);
    expect(screen.getByTestId('state-offline')).toHaveTextContent(
      'No network. You can keep adding families.',
    );
    expect(screen.getByTestId('add-household')).toBeEnabled();
    await openDetails();
    // That the last try came to nothing is no news here.
    expect(state()).toHaveTextContent('1 family not yet sent');
    expect(screen.queryByTestId(/^why-/)).toBeNull();
    expect(screen.getByTestId('sync-now')).toBeDisabled();
    expect(screen.getByTestId('sync-now')).toHaveAccessibleName('Sent when there is network');
    await press('sync-now');
    expect(server.requests).toEqual([]);
  });

  it('say that it could not send and that nothing is lost, and try again', async () => {
    const { server } = await homeWith(2);
    server.refused.set(ANNA, [500, 'internal_error']);
    await openDetails();
    await press('sync-now');
    await settle();
    expect(why()).toHaveTextContent(/^Could not send\.Your families are safe on this phone\.$/);
    expect(rows()[0]).toHaveTextContent(/Tried \d+ times/);
    server.refused.clear();
    await press('sync-now');
    await settle();
    expect(state()).toHaveTextContent('All sent');
    expect(screen.queryByTestId(/^why-/)).toBeNull();
    expect(server.stored.size).toBe(2);
  });

  it('say that the server is busy where it had no time for a family', async () => {
    const { server } = await homeWith(1);
    server.instead = () => ({ answer: 'try_later', reason: 'busy' });
    await openDetails();
    await press('sync-now');
    await settle();
    expect(why()).toHaveTextContent(/^The server is busy\./);
    expect(rows()[0]).toHaveTextContent(/The server is busy\./);
  });

  it('say when the server wants to be left alone, and until when, whatever is pressed', async () => {
    const { server } = await homeWith(1);
    server.refused.set(ANNA, [503, 'try_later', 90]);
    await openDetails();
    await press('sync-now');
    await settle();
    expect(why()).toHaveTextContent(/^The server is busy\.Your families are safe on this phone\.$/);
    const next = screen.getByTestId('next-try');
    expect(next).toHaveTextContent(/^Next try: /);
    server.refused.clear();
    await press('sync-now');
    await settle();
    expect(server.requests).toHaveLength(1);
    expect(next).toHaveTextContent(/^Next try: /);
    // It comes by itself, as that line says.
    await act(() => jest.advanceTimersByTimeAsync(120_000));
    await settle();
    expect(state()).toHaveTextContent('All sent');
    expect(screen.queryByTestId('next-try')).toBeNull();
    expect(server.requests).toHaveLength(2);
  });

  it('say that no answer came, and on Home too when it is for the date of the phone', async () => {
    const { server } = await homeWith(1);
    server.arriving = () => Promise.reject(new TypeError());
    await openDetails();
    await press('sync-now');
    await settle();
    expect(why()).toHaveTextContent(/^The server did not answer\./);
    expect(screen.queryByTestId('check-date', HIDDEN)).toBeNull();
    // The receipt that comes now has the time of the server.
    server.arriving = () => undefined;
    await press('sync-now');
    await settle();
    expect(state()).toHaveTextContent('All sent');

    // The phone's battery was empty, and its clock begins anew.
    jest.setSystemTime(Date.parse('2024-01-01T00:00:00Z'));
    server.arriving = () => Promise.reject(new TypeError());
    await save(1);
    await settle();
    expect(why()).toHaveTextContent(/^Check the date on this phone/);
    expect(onHome('check-date')).toHaveTextContent(/^Check the date on this phone/);
    // It stands there until the date is right, also while the phone tries again.
    let fail = (): void => undefined;
    server.arriving = () => new Promise((_, refuse) => (fail = () => refuse(new TypeError())));
    await press('sync-now');
    expect(state()).toHaveTextContent('Sending now');
    expect(onHome('check-date')).toBeOnTheScreen();
    await act(async () => fail());
    await settle();
    jest.setSystemTime(NOW);
    server.arriving = () => undefined;
    await press('sync-now');
    await settle();
    expect(waits()).toHaveTextContent(/^All sent/);
    expect(screen.queryByTestId('check-date', HIDDEN)).toBeNull();
  });

  it('say which families need attention: those that the server refused again and again', async () => {
    const { server } = await homeWith(3);
    const [stuck] = await records().listRecords();
    let isRefused = true;
    server.instead = ({ record_id }) =>
      isRefused && record_id === stuck?.id ? { answer: 'try_later', reason: 'too_large' } : null;
    await openDetails();
    for (let time = 1; time <= 5; time += 1) {
      expect(screen.queryByTestId('home-attention', HIDDEN)).toBeNull();
      await press('sync-now');
      await settle();
    }
    expect(onHome('home-attention')).toHaveTextContent('1 family needs attention');
    expect(waits()).toHaveTextContent(/^1 family not yet sent/);
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toHaveTextContent(new RegExp(`^${stuck?.reference}Needs attention`));
    expect(rows()[0]).toHaveTextContent(/Tried \d times.*could not take it yet\.Next try: /);
    // It is never given up: an hour later it goes again by itself.
    isRefused = false;
    await act(() => jest.advanceTimersByTimeAsync(3_601_000));
    await settle();
    expect(screen.queryByTestId('home-attention', HIDDEN)).toBeNull();
    expect(waits()).toHaveTextContent(/^All sent/);
    expect(server.stored.size).toBe(3);
  });

  it('count the families of a member who was switched off as sent', async () => {
    const { server } = await homeWith(1);
    server.refused.set(ANNA, [403, 'member_switched_off']);
    await openDetails();
    await press('sync-now');
    await settle();
    expect(waits()).toHaveTextContent(/^All sent/);
    expect(screen.queryByTestId('home-attention', HIDDEN)).toBeNull();
    expect(server.requests.map(({ on }) => on)).toEqual([`cca_${ANNA}`, `ccu_${ANNA}`]);
    expect(await records().countByState()).toMatchObject({ saved: 0, held: 1 });
  });

  it('ask for a new sign-in where the session is over, and send all the same', async () => {
    const { phone, server, app } = await homeWith(1);
    server.sessions.delete(`cca_${ANNA}`);
    phone.replies = [refusal(401, 'session_expired')];
    await openDetails();
    await press('sync-now');
    await settle();
    expect(server.requests.map(({ on }) => on)).toEqual([`cca_${ANNA}`, `ccu_${ANNA}`]);
    expect(await records().countByState()).toMatchObject({ saved: 0, held: 1 });
    // Until then the server holds them, so it is said also where none waits any more.
    expect(state()).toHaveTextContent('All sent');
    expect(why()).toHaveTextContent(/^Sign in again to send/);
    await goBack();
    const banner = screen.getByTestId('sign-in-to-send');
    expect(banner).toHaveTextContent(/^Sign in again to send/);
    // It stays where it is while the next one goes.
    let answer = (): void => undefined;
    server.arriving = () => new Promise((resolve) => (answer = resolve));
    await save(1);
    expect(waits()).toHaveTextContent(/^Sending now/);
    expect(screen.getByTestId('sign-in-to-send')).toBeOnTheScreen();
    server.arriving = () => undefined;
    await act(async () => answer());
    await settle();
    expect(server.stored.size).toBe(2);

    await tap(within(banner).getByRole('button', { name: 'Sign in again' }));
    expect(app.getPathname()).toBe('/mobile');
    server.sessions.set('cca_again', ANNA);
    await signInAs(phone, signedIn(ANNA, { device_id: ANNA, access_token: 'cca_again' }));
    await settle();
    expect(app.getPathname()).toBe('/');
    expect(screen.queryByTestId('sign-in-to-send')).toBeNull();
    expect(waits()).toHaveTextContent(/^All sent/);
    await save(1);
    await settle();
    expect(server.requests.map(({ on }) => on).slice(2)).toEqual([`ccu_${ANNA}`, 'cca_again']);
    expect(await records().countByState()).toMatchObject({ saved: 0, held: 2, received: 1 });
  });

  it('open one page for a double tap on the line', async () => {
    const { app } = await homeWith(1);
    const line = waits();
    await openDetails();
    await user.press(line);
    expect(app.getPathname()).toBe('/sync-details');
    await goBack();
    expect(app.getPathname()).toBe('/');
  });
});

it('is right too for whoever signs in again while their families are on the way', async () => {
  const { phone, server } = await homeWith(1);
  let answer = (): void => undefined;
  server.arriving = () => new Promise((resolve) => (answer = resolve));
  await openDetails();
  await press('sync-now');
  await signInAgain();
  await signInAs(phone, signedIn(ANNA, { device_id: ANNA, access_token: 'cca_again' }));
  expect(waits()).toHaveTextContent('Sending now');
  await act(async () => answer());
  await settle();
  expect(waits()).toHaveTextContent(/^All sent/);
  expect(server.requests).toHaveLength(1);
});

describe('without a press', () => {
  it('what waits goes when the app is opened or in front, a family saved, or a network there', async () => {
    const { phone, app } = await homeWith(1);
    await app.unmount();
    await act(() => openApp(phone, '/', (phone.census as FakeServer).keys));
    await settle();
    expect(waits()).toHaveTextContent(/^All sent/);
    await save(1);
    await settle();
    expect(own()).toHaveTextContent(`${THANKS} 2 families.`);
    expect(waits()).toHaveTextContent(/^All sent/);

    const server = phone.census as FakeServer;
    server.status = 502;
    await save(1);
    await settle();
    expect(waits()).toHaveTextContent(/^1 family not yet sent/);
    server.status = 200;
    await bringToFront();
    await settle();
    expect(waits()).toHaveTextContent(/^All sent/);

    phone.census = null;
    await connect(false);
    await save(1);
    await settle();
    expect(waits()).toHaveTextContent(/^1 family not yet sent/);
    phone.census = server;
    await connect(true);
    await settle();
    expect(waits()).toHaveTextContent(/^All sent/);
    expect(server.stored.size).toBe(4);
  });
});

describe('a second member on the same phone', () => {
  async function signInBina(phone: Phone) {
    await signInAgain();
    await user.clear(screen.getByTestId('mobile-number'));
    await type('mobile-number', BELA);
    await signInAs(phone, signedIn(BINA, { device_id: BINA }));
    await settle();
  }

  it('is shown how many of the first wait and nothing else, and sends in their own name', async () => {
    const { phone, server } = await homeWith(2);
    const references = (await records().listRecords()).map(({ reference }) => reference);
    server.status = 502;
    await openDetails();
    await press('sync-now');
    await settle();
    expect(why()).toHaveTextContent(/^The server did not answer\./);
    await signInBina(phone);
    expect(own()).toHaveTextContent('No families yet');
    expect(onHome('others-waiting')).toHaveTextContent(
      '2 families that others added on this phone are not yet sent',
    );
    expect(screen.queryByTestId('sync-status', HIDDEN)).toBeNull();

    server.status = 200;
    await save(1);
    await settle();
    expect(own()).toHaveTextContent(`${THANKS} 1 family.`);
    expect(waits()).toHaveTextContent(/^All sent/);
    // Those of the first go after it, on her credential and never in the name of Bina.
    const last = server.requests.slice(-2).map(({ on, items }) => [on, items.length]);
    expect(last).toEqual([
      [`cca_${BINA}`, 1],
      [`ccu_${ANNA}`, 2],
    ]);
    expect(screen.queryByTestId('others-waiting', HIDDEN)).toBeNull();
    await openDetails();
    expect(state()).toHaveTextContent('All sent');
    expect(screen.queryByTestId(/^why-/)).toBeNull();
    for (const theirs of references) expect(screen.queryByText(theirs, HIDDEN)).toBeNull();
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
