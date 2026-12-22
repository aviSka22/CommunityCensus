import { act, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { Phone } from '@/dev/phone';
import { choose } from '@/dev/render';
import { openApp, press, signInOn } from '@/dev/whole-app';

const mockWhole = () => jest.requireActual<typeof import('@/dev/whole-app')>('@/dev/whole-app');
jest.mock('@/services/auth', () => mockWhole().auth);
jest.mock('@/services/local-store', () => mockWhole().localStore);
jest.mock('@/services/collection/app-form', () => mockWhole().appForm);
jest.mock('expo-network', () => mockWhole().network);
// What needs a phone. The lines about the store are the real ones.
jest.mock('@/dev/self-check/toolchain/phone-parts', () => ({ phoneParts: {} }));
jest.mock('@/dev/self-check/toolchain/checks', () => ({
  ...jest.requireActual<object>('@/dev/self-check/toolchain/checks'),
  runToolchainChecks: () => Promise.resolve([]),
}));

const ANNA_ID = '5f0c9b52-8a6b-4f3e-9d0f-2f6f3f0a1b01';
type Open = (link: { readonly url: string }) => void;
interface Linking {
  addEventListener: (what: 'url', open: Open) => { remove: () => void };
}

const told: string[] = [];
const goOn = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));
/** The app as it runs, with Anna signed in, and what follows a link into it. */
async function start() {
  jest.spyOn(console, 'info').mockImplementation((line: string) => void told.push(line));
  let open: Open = () => undefined;
  jest
    .spyOn(jest.requireMock<Linking>('expo-linking'), 'addEventListener')
    .mockImplementation((_what, listener) => {
      open = listener;
      return { remove: () => undefined };
    });
  await act(() => choose({ language: 'en', languageChosen: 'yes' }));
  const phone = await signInOn(new Phone(), ANNA_ID, undefined, { device_id: ANNA_ID });
  await openApp(phone);
  /** Gives what the form and the store said, when they have said so much. */
  return async (page: string, lines = 1) => {
    const answers = () => told.filter((line) => /^(form|store) /.test(line));
    told.length = 0;
    await act(() => open({ url: `org.example.app://${page}` }));
    // The files are real ones and take their time. One line too many would come right after them.
    while (answers().length < lines) await goOn(50);
    await goOn(1000);
    return answers();
  };
}
// Not between the tests: the router keeps the listening function that it took first.
afterAll(() => jest.restoreAllMocks());

/**
 * `e2e/form/run.ts` opens these two pages one after another in the app that runs, and rests on
 * this: each opening writes its lines once, and they tell what the form and the store hold.
 */
it('fills the form and tells what is held, once for each link that is opened', async () => {
  const follow = await start();
  for (const number of [0, 1]) {
    expect(await follow(`fill?household=${number}`)).toEqual([`form ${number} filled`]);
    expect(screen.getByTestId('step-review')).toBeOnTheScreen();
    expect(await follow('self-check')).toEqual([`store ${number} ${number} review`]);
    expect(await follow(`fill?household=${number}`)).toEqual([`form ${number} kept`]);
    await press('save');
    expect(screen.getByTestId('reference')).toHaveTextContent(`K7FM-000${number + 1}`);
    expect(await follow('self-check')).toEqual([`store ${number + 1} ${number + 1} none`]);
    // The driver takes the times that stand before the line about the store.
    const before = told.slice(
      0,
      told.findIndex((line) => line.startsWith('store')),
    );
    expect(before.filter((line) => line.startsWith('timing'))).toHaveLength(3);
    expect(told.filter((line) => line.startsWith('timing'))).toHaveLength(3);
    // Every line of the screen, for the drivers that ask for more.
    const verified = told.filter((line) => line.startsWith('check records-verified'));
    expect(verified).toEqual([`check records-verified ${number + 1} of ${number + 1}`]);
  }
}, 60_000);

it('does what a link asks for once for each opening, and tells everything again', async () => {
  const follow = await start();
  const entered = () => told.filter((line) => line.startsWith('check records-entered'));
  const link = 'self-check?do=enter-households';
  expect(await follow(link, 2)).toEqual(['store 0 0 none', 'store 20 20 none']);
  expect(entered()).toEqual(['check records-entered 20 of 20']);
  // The screen stands already. The router takes a link for a new one when anything in it differs.
  expect(await follow(`${link}&n=2`, 2)).toEqual(['store 20 20 none', 'store 40 40 none']);
  expect(entered()).toEqual(['check records-entered 20 of 20']);
  for (const page of ['self-check', 'self-check?do=no-such-thing']) {
    expect(await follow(page)).toEqual(['store 40 40 none']);
    expect(entered()).toEqual([]);
  }
  await follow(link, 2);
  // Coming back to the screen reads anew. It is no new opening of the link.
  await act(() => router.navigate('/gallery'));
  told.length = 0;
  await act(() => router.back());
  while (!told.includes('store 60 60 none')) await goOn(50);
  await goOn(2000);
  expect(told.filter((line) => line.startsWith('store '))).toHaveLength(1);
  expect(entered()).toEqual([]);
}, 60_000);
