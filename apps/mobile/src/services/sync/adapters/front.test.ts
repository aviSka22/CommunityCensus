/** @jest-environment node */
import { front } from './front';

type Listener = (state: string) => void;
interface Phone {
  readonly AppState: { currentState: string };
  readonly listeners: Set<Listener>;
}

jest.mock('react-native', () => {
  const listeners = new Set<Listener>();
  const AppState = {
    currentState: 'active',
    addEventListener(what: string, listener: Listener) {
      if (what === 'change') listeners.add(listener);
      return { remove: () => listeners.delete(listener) };
    },
  };
  return { AppState, listeners };
});
const { AppState, listeners } = jest.requireMock<Phone>('react-native');

function become(...states: readonly string[]): void {
  for (const state of states) {
    AppState.currentState = state;
    listeners.forEach((listener) => listener(state));
  }
}
/** What was told from here on. */
function heard(): boolean[] {
  const told: boolean[] = [];
  front.onChange((isInFront) => told.push(isInFront));
  return told;
}

beforeEach(() => {
  AppState.currentState = 'active';
  listeners.clear();
});

it.each([
  ['active', true],
  ['inactive', true],
  ['background', false],
])('an app that is %s is before somebody: %s', (state, isInFront) => {
  AppState.currentState = state;
  expect(front.isInFront()).toBe(isInFront);
});

it('tells once of each time that the app is left and brought back', () => {
  const told = heard();
  become('inactive', 'background', 'background');
  expect(told).toEqual([false]);
  become('inactive', 'active', 'active');
  expect(told).toEqual([false, true]);
});

it('takes the notices of the phone for no leaving and no opening', () => {
  const told = heard();
  become('inactive', 'active', 'inactive', 'active');
  expect(told).toEqual([]);
});

it('tells of an app that the phone has started in the background, once somebody opens it', () => {
  AppState.currentState = 'background';
  const told = heard();
  become('inactive');
  expect(told).toEqual([]);
  become('active');
  expect(told).toEqual([true]);
});

it('tells nothing any more once nobody listens', () => {
  const told: boolean[] = [];
  const stop = front.onChange((isInFront) => told.push(isInFront));
  stop();
  become('background', 'active');
  expect(told).toEqual([]);
});
