import { AppState } from 'react-native';

import { ANNA } from '@/services/record-store/testing';
import type { SyncEvent } from '@/services/sync/events';
import { TestClock } from '@/services/sync/testing';
import { Killed } from '@/storage/node/phone';

import { openSendingApp } from './testing';

/**
 * A phone wakes the app, whose member has left it. These are the app's own modules, and the phone
 * runs what they told it to: nobody is there, no screen is drawn, and nothing was opened before.
 */
jest.mock('expo-constants', () =>
  jest.requireActual<typeof import('@/dev/phone-edges')>('@/dev/phone-edges').constants(),
);
jest.mock('@/storage/expo', () =>
  jest.requireActual<typeof import('@/dev/phone-edges')>('@/dev/phone-edges').storage(),
);
const { census, phone } =
  jest.requireActual<typeof import('@/dev/phone-edges')>('@/dev/phone-edges');
let mockIds = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `id-${++mockIds}` }));

type Task = () => Promise<string>;
jest.mock('expo-background-task', () => ({
  BackgroundTaskResult: { Success: 'success', Failed: 'failed' },
  addExpirationListener: () => ({ remove: () => undefined }),
  registerTaskAsync: () => Promise.resolve(),
}));
jest.mock('expo-task-manager', () => {
  const tasks: Task[] = [];
  return { tasks, defineTask: (_name: string, task: Task) => void tasks.push(task) };
});
const { tasks } = jest.requireMock<{ tasks: Task[] }>('expo-task-manager');
const wake = () => tasks[0]?.();

/** What the app that the phone has started is made of. */
interface Started {
  readonly events: SyncEvent[];
  readonly appOpen: typeof import('@/services/app-open').appOpen;
  readonly localStore: typeof import('@/services/local-store').localStore;
}
let app: Started;

beforeAll(async () => {
  // Anna saved twenty households where there was no network, and the phone ended the app.
  const clock = new TestClock();
  clock.set(Date.now());
  const before = await openSendingApp({ phone, server: census, clock });
  await before.signIn(ANNA);
  census.arriving = () => Promise.reject(new TypeError());
  await before.save(20);
  expect(() => before.end()).toThrow(Killed);
  census.arriving = () => undefined;
  census.requests.length = 0;

  globalThis.fetch = census.fetch as typeof fetch;
  Object.assign(AppState, { currentState: 'background' });
  // As the entry of the app does it: nothing is loaded before this but the tasks.
  jest.requireActual('./background');
  const { engine } = jest.requireActual<typeof import('./index')>('./index');
  const { appOpen } =
    jest.requireActual<typeof import('@/services/app-open')>('@/services/app-open');
  const { localStore } =
    jest.requireActual<typeof import('@/services/local-store')>('@/services/local-store');
  const events: SyncEvent[] = [];
  engine.subscribe((event) => void (event !== null && events.push(event)));
  app = { events, appOpen, localStore };
});

it('has told the phone what to run before anything is asked for', () => {
  expect(tasks).toHaveLength(1);
  expect(app.localStore.hasLooked()).toBe(false);
});

it('sends all that waits in one run, and a second moment during it starts none', async () => {
  const over = await Promise.all([wake(), wake()]);
  expect(over).toEqual(['success', 'success']);
  expect(app.events.filter(({ kind }) => kind === 'run_started')).toEqual([
    { kind: 'run_started', trigger: 'background' },
  ]);
  expect(census.requests.map(({ on, items }) => [on, items.length])).toEqual([[`cca_${ANNA}`, 20]]);
  expect(await app.localStore.records()?.countByState()).toMatchObject({ saved: 0, received: 20 });
});

it('asks the server for nothing where nothing waits', async () => {
  census.requests.length = 0;
  expect(await wake()).toBe('success');
  expect(census.requests).toEqual([]);
});

it('is no start of the app that is timed, also not once somebody opens it', () => {
  const before = app.appOpen.taken();
  Object.assign(AppState, { currentState: 'active' });
  app.appOpen.drawn();
  expect(app.appOpen.taken()).toEqual(before);
});
