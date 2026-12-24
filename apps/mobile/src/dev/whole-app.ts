import { readdirSync } from 'node:fs';
import { join } from 'node:path';

import { act, screen, userEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { useEffect, useSyncExternalStore } from 'react';
import { BackHandler } from 'react-native';

import { onceForTwo, SECOND_TAP_MS } from '@/design-system/base/second-tap';
import type { Client } from '@/network/client';
import { createAppLock, type AppLock } from '@/services/app-lock/app-lock';
import type { Auth } from '@/services/auth/auth';
import { tenDigits } from '@/services/auth/mobile';
import type { Collection } from '@/services/collection';
import { createCollection } from '@/services/collection/flow';
import { createTiming } from '@/services/collection/timing';
import { createOnlineCheck } from '@/services/duplicates/online-check';
import { pageOf } from '@/services/form-engine/definitions/testing';
import type { LocalStore } from '@/services/local-store/local-store';
import { createOwnEntries, type OwnEntries } from '@/services/own-entries/own-entries';
import type { FakeLocation } from '@/services/location/testing';
import type { HeldPlaces } from '@/services/places/store';
import { carriedList, startPlaces } from '@/services/places/testing';
import { progressOf } from '@/services/sending/progress';
import { createStepUp, SignInFirst, type StepUp } from '@/services/step-up/step-up';
import { phoneClock } from '@/services/sync/adapters/clock';
import { createCheckin } from '@/services/sync/checkin';
import { FACTS, FakeCheckins, newId } from '@/services/sync/checkin-testing';
import { onContact } from '@/services/sync/contact';
import { createEngine, type Engine } from '@/services/sync/engine';
import type { TrustedKeys } from '@/services/sync/keys';
import { FakeServer } from '@/services/sync/testing';
import { createTransport } from '@/services/sync/transport';
import { createTriggers, type Front, type Triggers } from '@/services/sync/triggers';
import { createDatabaseKeys } from '@/storage/key-manager';
import { memoryKeys, nodeRandom, nodeSha256 } from '@/storage/node';

import { ANNA, sentCode, signedIn, type Phone } from './phone';
import type { MemberFileParts } from './self-check/search';

/** What the app that is open now is made of. */
export interface Running {
  auth: Auth;
  server: Client;
  store: LocalStore;
  collection: Collection;
  places: HeldPlaces;
  location: FakeLocation;
  engine: Engine;
  sending: Triggers;
  ownEntries: OwnEntries;
  lock: AppLock;
  stepUp: StepUp;
  /** What looks into the members' files beside the store. */
  memberFiles: MemberFileParts;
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
/** In place of `services/places/app-places`. */
export const appPlaces = {
  get places() {
    return running.places;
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
  useSyncStatus: () => useFollowed({ ...running.engine, state: running.engine.status }),
};
/** In place of `services/own-entries`. */
export const ownEntries = {
  ownEntries: {
    start: () => running.ownEntries.start(running.engine),
    list: (how?: { isAskedFor?: boolean }) => running.ownEntries.list(how),
    more: () => running.ownEntries.more(),
  },
  useElsewhere: () => {
    const { subscribe, elsewhere } = running.ownEntries;
    return useSyncExternalStore(subscribe, elsewhere, elsewhere);
  },
  useOwnEntries(isInFront: boolean, offline: boolean) {
    useEffect(() => {
      if (isInFront && !offline) void running.ownEntries.list();
    }, [isInFront, offline]);
    return useFollowed(running.ownEntries);
  },
};
/**
 * The lock of the app and what confirms with it. Every page behind the gates stands on them and
 * every sign-in tells them, so they are played wherever this file is, and no test names them.
 */
const mockWhole = () => jest.requireActual<typeof import('./whole-app')>('./whole-app');
jest.mock('@/services/app-lock', () => mockWhole().appLock);
jest.mock('@/services/step-up', () => mockWhole().stepUp);
export const appLock = {
  get appLock() {
    return running.lock;
  },
  useIsUnlocked: () => useSyncExternalStore(running.lock.subscribe, running.lock.isOpen),
  useIsInFront: () => useSyncExternalStore(front.onChange, front.isInFront),
};
export const stepUp = {
  SignInFirst,
  get stepUp() {
    return running.stepUp;
  },
};
/** In place of `self-check/toolchain/phone-parts`. The toolchain's own checks need a phone. */
export const phoneParts = {
  phoneParts: {},
  get memberFileParts() {
    return running.memberFiles;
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

const following = new Set<(isInFront: boolean) => void>();
let isBefore = true;
const front: Front = {
  isInFront: () => isBefore,
  onChange(listener) {
    following.add(listener);
    return () => void following.delete(listener);
  },
};
const become = (isInFront: boolean) =>
  act(() => {
    isBefore = isInFront;
    following.forEach((listener) => listener(isInFront));
  });
/** Something else is before the app now. */
export const leaveApp = () => become(false);
/** The app was behind another one. */
export const bringToFront = () => become(true);

/** Android asks who wants its Back button, the last one who listens first. */
const wantBack = new Set<() => boolean | null | undefined>();
/** For a `beforeEach`: from here on the test can press that button. */
export function followBack(): void {
  wantBack.clear();
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    const wants = () => handler({} as never);
    wantBack.add(wants);
    return { remove: () => void wantBack.delete(wants) };
  });
}
/** False: nobody in the app wanted it, so the phone leaves the app. */
export async function pressBack(): Promise<boolean> {
  let isTaken = false;
  await act(() => {
    isTaken = [...wantBack].reverse().some((wants) => wants() === true);
  });
  return isTaken;
}

/** The test that the open app belongs to, and the newest step of its hand. */
let test: string | undefined;
let step: Promise<unknown> = Promise.resolve();
/**
 * A test that ran over its time goes on beside the next one, which has another app on the screen.
 * It stops at its next step, and the next test waits for the one that it was in.
 */
export function take<Done>(act: () => Promise<Done>): Promise<Done> {
  if (expect.getState().currentTestName !== test) throw new Error('This test is over.');
  const taken = act();
  step = taken.catch(() => undefined);
  return taken;
}

let list: string | undefined;
/** The file of places in the app of every phone: a small one, made once for a test file. */
export const listOfApp = (): string => (list ??= carriedList());

/** Puts the parts of the app together on this phone. `renderRouter` then draws it. */
export function assemble(phone: Phone, keys: TrustedKeys = new Map()): Running {
  test = expect.getState().currentTestName;
  [hasNetwork, isBefore] = [true, true];
  running.auth = phone.start();
  running.store = phone.startStore(running.auth);
  running.places = startPlaces(phone.disk, listOfApp());
  running.location = phone.location.startAnew();
  const { server } = phone;
  const clock = { now: () => new Date() };
  running.collection = createCollection({
    records: () => running.store.records(),
    ownBeside: () => running.store.keptWaiting() + running.ownEntries.elsewhere(),
    forms: () => running.store.forms(),
    freeBytes: () => phone.disk.freeBytes,
    clock,
    random: nodeRandom,
    timing: createTiming(() => performance.now()),
    places: running.places,
    recentPlaces: () => running.store.recentPlaces(),
    location: running.location,
    askOnline: createOnlineCheck({
      ...{ server, isOffline: () => Promise.resolve(!hasNetwork) },
      ...{ open: running.store, clock, random: nodeRandom },
    }),
  });
  running.store.subscribe(running.collection.followMember);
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
    ...{ engine: running.engine, open: running.store, front },
    onNetwork(listener) {
      const hear: Hear = ({ isConnected }) => {
        if (isConnected) listener();
      };
      hearing.add(hear);
      return () => void hearing.delete(hear);
    },
  });
  running.ownEntries = createOwnEntries({
    ...{ server, open: running.store, places: running.places, clock: phoneClock },
    isOffline: () => Promise.resolve(!hasNetwork),
  });
  const shared = {
    keys: phone.keyStore(),
    ...{ auth: running.auth, random: nodeRandom, sha256: nodeSha256 },
  };
  running.lock = createAppLock({
    ...shared,
    ...{ phone: phone.ownLock, front, roles: () => phone.roles },
    clock: { ...phoneClock, sinceBoot: () => Promise.resolve(performance.now() - phone.startedAt) },
  });
  running.stepUp = createStepUp({
    ...shared,
    ...{ server, lock: running.lock, clock: phoneClock },
    onContact: (contact) => onContact(running.engine, contact),
  });
  running.memberFiles = {
    storage: phone.disk.parts().storage,
    keys: createDatabaseKeys(memoryKeys(phone.keys), nodeRandom),
  };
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
 * What a server says at a check-in: beside all that it keeps of it, what the servers of the form and
 * of the places have for this member that the phone does not (S17). Without one it has nothing new.
 */
export function checkinsOf({ reference }: Phone): FakeCheckins {
  const checkins = new FakeCheckins();
  checkins.more = ({ memberId, isOnSession, report: { markers } }) => {
    if (!isOnSession) return {};
    const { forms, places } = reference;
    const page = forms && pageOf(forms, memberId, markers.forms);
    return {
      form_test_group: page?.test_group ?? false,
      reference: {
        forms_marker: page?.marker ?? markers.forms,
        places: {
          list_id: places?.listId ?? 'synthetic-1',
          version: places?.version ?? markers.places_version ?? 1,
        },
      },
    };
  };
  return checkins;
}

/** From here on the phone finds a server for its households, and to check in with. */
export function censusFor(phone: Phone, member: string): FakeServer {
  const census = new FakeServer();
  census.sessions.set(`cca_${member}`, member);
  census.checkIn = checkinsOf(phone).answer;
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
