import { act, screen } from '@testing-library/react-native';

import { NoAnswer } from '@/network/errors';

import { Phone, refusal } from './phone';
import { choose } from './render';
import { openApp } from './whole-app';

const mockWhole = () => jest.requireActual<typeof import('@/dev/whole-app')>('@/dev/whole-app');
jest.mock('@/services/auth', () => mockWhole().auth);
jest.mock('@/services/local-store', () => mockWhole().localStore);
jest.mock('@/services/collection/app-form', () => mockWhole().appForm);
jest.mock('@/services/places/app-places', () => mockWhole().appPlaces);
jest.mock('expo-network', () => mockWhole().network);
jest.mock('@/dev/form-preview/form-files');
jest.mock('@/dev/self-check/toolchain/phone-parts', () => ({ phoneParts: {} }));

const goOn = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

/** The page on a phone where nobody has signed in, and what it told the phone's log. */
async function open(replies: Phone['replies']) {
  const told: string[] = [];
  jest.spyOn(console, 'info').mockImplementation((line: string) => void told.push(line));
  await act(() => choose({ language: 'en', languageChosen: 'yes' }));
  const phone = new Phone();
  phone.replies = replies;
  const { unmount } = await openApp(phone, '/server');
  return { phone, told, unmount };
}

it('asks the server until it is ready, and says after how many questions', async () => {
  const { phone, told } = await open([
    new NoAnswer('too_slow'),
    // It answers, and has no database yet.
    refusal(503, 'not_ready'),
    { status: 'ready' },
  ]);
  expect(screen.getByTestId('server-asked')).toHaveTextContent('Question 1');
  expect(screen.queryByTestId('server-answered')).toBeNull();
  await goOn(1000);
  expect(screen.getByTestId('server-asked')).toHaveTextContent('Question 2');
  expect(screen.queryByTestId('server-answered')).toBeNull();
  await goOn(1000);
  expect(screen.getByTestId('server-asked')).toHaveTextContent('Question 3');
  expect(screen.getByTestId('server-answered')).toHaveTextContent('Answered after 2 s');
  expect(told).toEqual(['server 3 2']);
  await goOn(10_000);
  expect(phone.sent.map(({ route }) => route)).toEqual(Array(3).fill('/v1/health/ready'));
});

it('asks no more once the page is left', async () => {
  const { phone, unmount } = await open([new NoAnswer('out_of_reach')]);
  await unmount();
  await goOn(10_000);
  expect(phone.sent).toHaveLength(1);
});
