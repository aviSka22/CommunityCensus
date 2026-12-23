import { readdirSync } from 'node:fs';
import { join } from 'node:path';

import { act, screen, userEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { useSyncExternalStore } from 'react';

import { onceForTwo, SECOND_TAP_MS } from '@/design-system/base/second-tap';
import type { Client } from '@/network/client';
import type { Auth } from '@/services/auth/auth';
import { tenDigits } from '@/services/auth/mobile';
import type { Collection } from '@/services/collection';
import { createCollection } from '@/services/collection/flow';
import { createTiming } from '@/services/collection/timing';
import { pageOf } from '@/services/form-engine/definitions/testing';
import type { LocalStore } from '@/services/local-store/local-store';
import { progressOf } from '@/services/sending/progress';
import { phoneClock } from '@/services/sync/adapters/clock';
import { createCheckin } from '@/services/sync/checkin';
import { FACTS, FakeCheckins, newId } from '@/services/sync/checkin-testing';
import { createEngine, type Engine } from '@/services/sync/engine';
import type { TrustedKeys } from '@/services/sync/keys';
import { FakeServer } from '@/services/sync/testing';
import { createTransport } from '@/services/sync/transport';
import { createTriggers, type Triggers } from '@/services/sync/triggers';
import { nodeRandom } from '@/storage/node';

import { ANNA, sentCode, signedIn, type Phone } from './phone';

/** What the app that is open now is made of. */
export interface Running {
  auth: Auth;
  server: Client;
  store: LocalStore;
  collection: Collection;
  engine: Engine;
  sending: Triggers;
}
export const running = {} as Running;

const useFollowed = <State>(followed: {
  readonly subscribe: (listener: () => void) => () => void;
  readonly state: () => State;
}): State => useSyncExternalStore(followed.subscribe, followed.state, followed.state);

/**
 * In place of the modules that hold the app's one sign-in, store and form, which need a phone. A
 * test names each: `jest.mock('@/services/auth', () => jest.requireActual('@/dev/whole-app').auth)`.
 */
export const auth = {
  tenDigits,
  get auth() {
    return running.auth;
  },
  get server() {
    return running.server;
  },
  useAuth: () => useFollowed(running.auth),
};
export const localStore = {
  get localStore() {
    return running.store;
  },
  useLocalStore: () => useFollowed(running.store),
};
/** In place of `services/collection/app-form`: the rest of that service is the app's own. */
export const appForm = {
  get appForm() {
    return running.collection;
  },
};
export const sending = {
  get sending() {
    return running.sending;
  },
  get engine() {
    return running.engine;
  },
  lastRun: () => running.engine.state().last,
  useSending() {
    const { subscribe, status } = running.engine;
    const { memberId } = useFollowed(running.auth);
    const { sessionOver } = useFollowed({ subscribe, state: status });
    return progressOf(useFollowed(running.engine), memberId, sessionOver);
  },
};
type Hear = (state: { readonly isConnected: boolean }) => void;
const hearing = new Set<Hear>();
let hasNetwork = true;
/** In place of `expo-network`. */
export const network = {
  addNetworkStateListener: (hear: Hear) => {
    hearing.add(hear);
    return { remove: () => hearing.delete(hear) };
  },
  getNetworkStateAsync: () => Promise.resolve({ isConnected: hasNetwork }),
};
/** The phone finds a network, or loses it. A page that opens later is told the same. */
export const connect = (isConnected: boolean) =>
  act(() => {
    hasNetwork = isConnected;
    hearing.forEach((hear) => hear({ isConnected }));
  });

const front = new Set<(isInFront: boolean) => void>();
/** Something else is before the app now. */
export const leaveApp = () => act(() => front.forEach((listener) => listener(false)));
/** The app was behind another one. */
export const bringToFront = () => act(() => front.forEach((listener) => listener(true)));

/** The test that the open app belongs to, and the newest step of its hand. */
let test: string | undefined;
let step: Promise<unknown> = Promise.resolve();
/**
 * A test that ran over its time goes on beside the next one, which has another app on the screen.
 * It stops at its next step, and the next test waits for the one that it was in.
 */
function take<Done>(act: () => Promise<Done>): Promise<Done> {
  if (expect.getState().currentTestName !== test) throw new Error('This test is over.');
  const taken = act();
  step = taken.catch(() => undefined);
  return taken;
}

/** Puts the parts of the app together on this phone. `renderRouter` then draws it. */
export function assemble(phone: Phone, keys: TrustedKeys = new Map()): Running {
  test = expect.getState().currentTestName;
  hasNetwork = true;
  running.auth = phone.start();
  running.store = phone.startStore(running.auth);
  running.collection = createCollection({
    records: () => running.store.records(),
    forms: () => running.store.forms(),
    freeBytes: () => phone.disk.freeBytes,
    clock: { now: () => new Date() },
    random: nodeRandom,
    timing: createTiming(() => performance.now()),
    lookups: {},
  });
  running.store.subscribe(running.collection.followMember);
  const { server } = phone;
  running.server = server;
  const transport = createTransport({ server, credentialOf: running.auth.uploadCredential });
  // The app's own. It is loaded here, where the test has said what stands in for the store.
  const { reference } =
    jest.requireActual<typeof import('@/services/reference')>('@/services/reference');
  running.engine = createEngine({
    ...{ open: running.store, transport, keys, clock: phoneClock },
    chance: Math.random,
    serverTime: running.auth.serverTime,
    afterBatches: createCheckin({
      ...{ open: running.store, transport, keys, now: phoneClock.now },
      ...{ facts: () => Promise.resolve(FACTS), reference, newId },
    }),
  });
  running.sending = createTriggers({
    engine: running.engine,
    open: running.store,
    front: {
      isInFront: () => true,
      onChange(listener) {
        front.add(listener);
        return () => void front.delete(listener);
      },
    },
    onNetwork(listener) {
      const hear: Hear = ({ isConnected }) => {
        if (isConnected) listener();
      };
      hearing.add(hear);
      return () => void hearing.delete(hear);
    },
  });
  return running;
}

/**
 * Loads the pages of the app, and those of a test build that are named. On a machine that does it
 * for the first time this takes longer than a test may, so a test file calls it outside its tests,
 * where no limit runs, and below its mocks.
 */
export function loadPages(...ofTestBuilds: readonly string[]): void {
  const folder = join(__dirname, '../../app');
  const pages = readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter(
    (file) => file.endsWith('.tsx') && !file.startsWith('(dev)'),
  );
  for (const file of [...pages, ...ofTestBuilds]) jest.requireActual(join(folder, file));
}

/** The whole app, opened at an address on this phone. */
export async function openApp(phone: Phone, initialUrl = '/', keys?: TrustedKeys) {
  await step;
  const { store } = assemble(phone, keys);
  const app = await renderRouter('./app', { initialUrl });
  // The files are real ones, so the first gate takes as long as they do. The app opens them by
  // itself: a check after its own would open them a second time.
  await act(async () => {
    if (store.state().protection === 'checking') await store.check();
  });
  return app;
}

/**
 * From here on the phone finds a server for its households, which says at each check-in what the
 * servers of the reference data have for this member that the phone does not (S17).
 */
export function censusFor(phone: Phone, member: string): FakeServer {
  const census = new FakeServer();
  census.sessions.set(`cca_${member}`, member);
  const checkins = new FakeCheckins();
  checkins.more = ({ memberId, report: { markers } }) => {
    if (phone.reference === null) return {};
    const { marker, test_group } = pageOf(phone.reference, memberId, markers.forms);
    const places = { list_id: 'synthetic-1', version: 1 };
    return { form_test_group: test_group, reference: { forms_marker: marker, places } };
  };
  census.checkIn = checkins.answer;
  phone.census = census;
  return census;
}

/** A member has signed in on this phone, and the app is closed. */
export async function signInOn(phone: Phone, member: string, mobile = ANNA, more: object = {}) {
  await step;
  const { auth: signIn, store } = assemble(phone);
  await store.check();
  phone.replies = [sentCode, signedIn(member, more)];
  await signIn.requestCode(mobile);
  await signIn.verifyCode('123456');
  phone.sent.length = 0;
  return phone;
}

export const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
/** A tap by itself: a button or an answer takes none that comes in a hurry after another. */
export const tap = (element: Parameters<typeof user.press>[0]) =>
  take(async () => {
    // The clock begins anew with every app that is opened, so the last tap is told to be now.
    onceForTwo(() => undefined)();
    await act(() => jest.advanceTimersByTimeAsync(SECOND_TAP_MS));
    await user.press(element);
  });
export const press = (testID: string) => tap(screen.getByTestId(testID));
/** The app goes on by itself until this is so. Its files and its answers take their own time. */
export async function until(isSo: () => boolean) {
  while (!isSo()) {
    await take(async () => {
      await act(() => jest.advanceTimersByTimeAsync(20));
    });
  }
}
export const type = (testID: string, text: string) =>
  take(() => user.type(screen.getByTestId(testID), text));
