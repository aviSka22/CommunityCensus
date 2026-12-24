/** @jest-environment node */
import { onNetwork } from './network';

interface State {
  readonly type: string;
  readonly isConnected: boolean;
  readonly isInternetReachable: boolean;
}
type Listener = (state: State) => void;
interface Network {
  known: Promise<State>;
  readonly listeners: Set<Listener>;
}

jest.mock('expo-network', () => {
  const listeners = new Set<Listener>();
  const network = {
    known: Promise.resolve({}),
    listeners,
    getNetworkStateAsync: () => network.known,
    addNetworkStateListener(listener: Listener) {
      listeners.add(listener);
      return { remove: () => listeners.delete(listener) };
    },
  };
  return network;
});
const network = jest.requireMock<Network>('expo-network');

const on = (type: string, isInternetReachable = true): State => ({
  ...{ type, isConnected: true, isInternetReachable },
});
const NONE: State = { type: 'NONE', isConnected: false, isInternetReachable: false };
const say = (...states: readonly State[]) =>
  states.forEach((state) => network.listeners.forEach((listener) => listener(state)));

/** An app that is listening, on a phone in this state. */
async function listening(state: State) {
  network.listeners.clear();
  network.known = Promise.resolve(state);
  const heard = jest.fn();
  const stop = onNetwork(heard);
  await network.known;
  await Promise.resolve();
  return { heard, stop };
}

it('calls back once each time that the phone is on a network again', async () => {
  const { heard } = await listening(on('WIFI'));
  say(NONE);
  expect(heard).not.toHaveBeenCalled();
  say(on('WIFI'), on('WIFI'));
  expect(heard).toHaveBeenCalledTimes(1);
  say(NONE, on('CELLULAR'));
  expect(heard).toHaveBeenCalledTimes(2);
});

it('calls back when the phone is on another network without a moment between, or can reach more', async () => {
  const { heard } = await listening(on('WIFI', false));
  say(on('WIFI', true));
  expect(heard).toHaveBeenCalledTimes(1);
  say(on('CELLULAR'));
  expect(heard).toHaveBeenCalledTimes(2);
});

it('takes what a phone says at the start for nothing new', async () => {
  const { heard } = await listening(on('WIFI'));
  say(on('WIFI'));
  expect(heard).not.toHaveBeenCalled();
});

it('believes what comes in before the phone has said how things stand', async () => {
  network.listeners.clear();
  let answer = (_state: State): void => undefined;
  network.known = new Promise((resolve) => (answer = resolve));
  const heard = jest.fn();
  onNetwork(heard);
  say(NONE, on('WIFI'));
  expect(heard).toHaveBeenCalledTimes(1);
  // It is older than what came in, so it says nothing any more.
  answer(NONE);
  await network.known;
  await Promise.resolve();
  say(on('WIFI'));
  expect(heard).toHaveBeenCalledTimes(1);
});

it('works also where the phone never says how things stand', async () => {
  network.listeners.clear();
  network.known = Promise.reject(new Error('not on this phone'));
  const heard = jest.fn();
  onNetwork(heard);
  await network.known.catch(() => undefined);
  say(on('WIFI'));
  expect(heard).toHaveBeenCalledTimes(1);
});

it('calls nobody back any more once nobody listens', async () => {
  const { heard, stop } = await listening(NONE);
  stop();
  say(on('WIFI'));
  expect(heard).not.toHaveBeenCalled();
});
