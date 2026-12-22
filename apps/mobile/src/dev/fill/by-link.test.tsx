import { act, screen } from '@testing-library/react-native';

import { Phone } from '@/dev/phone';
import { choose } from '@/dev/render';
import { openApp, press, signInOn } from '@/dev/whole-app';

const mockWhole = () => jest.requireActual<typeof import('@/dev/whole-app')>('@/dev/whole-app');
jest.mock('@/services/auth', () => mockWhole().auth);
jest.mock('@/services/local-store', () => mockWhole().localStore);
jest.mock('@/services/collection', () => mockWhole().collection);
jest.mock('expo-network', () => mockWhole().network);
// What needs a phone. The lines about the store are the real ones.
jest.mock('@/dev/toolchain-check/phone-parts', () => ({ phoneParts: {} }));
jest.mock('@/dev/toolchain-check/checks', () => ({
  ...jest.requireActual<object>('@/dev/toolchain-check/checks'),
  runToolchainChecks: () => Promise.resolve([]),
}));

const ANNA_ID = '5f0c9b52-8a6b-4f3e-9d0f-2f6f3f0a1b01';
type Open = (link: { readonly url: string }) => void;
interface Linking {
  addEventListener: (what: 'url', open: Open) => { remove: () => void };
}

/**
 * `e2e/form/run.ts` opens these two pages one after another in the app that runs, and rests on
 * this: each opening writes its lines once, and they tell what the form and the store hold.
 */
it('fills the form and tells what is held, once for each link that is opened', async () => {
  const told: string[] = [];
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
  const answers = () => told.filter((line) => !line.startsWith('timing'));
  const follow = async (page: string) => {
    const goOn = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));
    told.length = 0;
    await act(() => open({ url: `org.example.app://${page}` }));
    // The files are real ones and take their time. A second line would come right after the first.
    while (answers().length === 0) await goOn(50);
    await goOn(1000);
    return answers();
  };

  for (const number of [0, 1]) {
    expect(await follow(`fill?household=${number}`)).toEqual([`form ${number} filled`]);
    expect(screen.getByTestId('step-review')).toBeOnTheScreen();
    expect(await follow('toolchain')).toEqual([`store ${number} ${number} review`]);
    expect(await follow(`fill?household=${number}`)).toEqual([`form ${number} kept`]);
    await press('save');
    expect(screen.getByTestId('reference')).toHaveTextContent(`K7FM-000${number + 1}`);
    expect(await follow('toolchain')).toEqual([`store ${number + 1} ${number + 1} none`]);
    expect(told.filter((line) => line.startsWith('timing'))).toHaveLength(3);
  }
  jest.restoreAllMocks();
}, 60_000);
