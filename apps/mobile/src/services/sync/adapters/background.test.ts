/** @jest-environment node */
import { BUDGET_MS, defineBackground, registerBackground } from './background';

type Task = () => Promise<string>;
interface Tasks {
  readonly listeners: Set<() => void>;
  readonly registerTaskAsync: jest.Mock<Promise<void>, [string, { minimumInterval: number }]>;
}

jest.mock('expo-background-task', () => {
  const listeners = new Set<() => void>();
  return {
    BackgroundTaskResult: { Success: 'success', Failed: 'failed' },
    listeners,
    registerTaskAsync: jest.fn(() => Promise.resolve()),
    addExpirationListener(listener: () => void) {
      listeners.add(listener);
      return { remove: () => listeners.delete(listener) };
    },
  };
});
jest.mock('expo-task-manager', () => {
  const defined = new Map<string, Task>();
  return { defined, defineTask: (name: string, task: Task) => void defined.set(name, task) };
});
const { listeners, registerTaskAsync } = jest.requireMock<Tasks>('expo-background-task');
const { defined } = jest.requireMock<{ defined: Map<string, Task> }>('expo-task-manager');

/** What the phone runs under the name that it was given. */
function wake(): Promise<string> {
  const task = defined.get('send-households');
  if (task === undefined) throw new Error('The phone knows of no task.');
  return task();
}

afterEach(() => {
  jest.useRealTimers();
});

it('says what to run while the code is read, under the name that the phone keeps', async () => {
  const work = jest.fn(() => Promise.resolve());
  defineBackground(work);
  expect([...defined.keys()]).toEqual(['send-households']);
  expect(work).not.toHaveBeenCalled();
  expect(await wake()).toBe('success');
  expect(work).toHaveBeenCalledTimes(1);
});

it('tells the phone of work that failed, and never fails itself', async () => {
  defineBackground(() => Promise.reject(new Error('no')));
  expect(await wake()).toBe('failed');
  expect(listeners.size).toBe(0);
});

it.each<[string, () => void]>([
  ['after twenty-five seconds', () => jest.advanceTimersByTime(BUDGET_MS)],
  ['as soon as the phone takes its moment back', () => listeners.forEach((listen) => listen())],
])('ends its work %s, and leaves nothing behind', async (_when, end) => {
  jest.useFakeTimers();
  let budget: AbortSignal | undefined;
  defineBackground((signal) => {
    budget = signal;
    return new Promise((resolve) => signal.addEventListener('abort', () => resolve('ended')));
  });
  const over = wake();
  jest.advanceTimersByTime(BUDGET_MS - 1);
  expect(budget?.aborted).toBe(false);
  end();
  expect(budget?.aborted).toBe(true);
  expect(await over).toBe('success');
  expect(jest.getTimerCount()).toBe(0);
  expect(listeners.size).toBe(0);
});

it('asks the phone for a moment every hour, and is content where it gives none', async () => {
  await registerBackground();
  expect(registerTaskAsync).toHaveBeenCalledWith('send-households', { minimumInterval: 60 });
  registerTaskAsync.mockRejectedValueOnce(new Error('restricted'));
  await expect(registerBackground()).resolves.toBeUndefined();
});
