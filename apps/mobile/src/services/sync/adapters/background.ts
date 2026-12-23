import {
  addExpirationListener,
  BackgroundTaskResult,
  registerTaskAsync,
} from 'expo-background-task';
import { defineTask } from 'expo-task-manager';

/** The phone keeps the task under this name, also over an update of the app. It never changes. */
export const BACKGROUND_TASK = 'send-households';
/** The one interval (stage S16). The phone decides when it really runs, and may never do so. */
const EVERY_MINUTES = 60;
/** An iPhone gives an app that it wakes about thirty seconds, and the rest is for closing down. */
export const BUDGET_MS = 25_000;

/**
 * Says what the phone runs when it wakes the app. It has to be said while the app's code is read,
 * because then no screen is ever drawn. `budget` ends the work before the phone does.
 */
export function defineBackground(work: (budget: AbortSignal) => Promise<unknown>): void {
  defineTask(BACKGROUND_TASK, async () => {
    const budget = new AbortController();
    const end = () => budget.abort();
    const timer = setTimeout(end, BUDGET_MS);
    const expired = addExpirationListener(end);
    try {
      await work(budget.signal);
      return BackgroundTaskResult.Success;
    } catch {
      return BackgroundTaskResult.Failed;
    } finally {
      clearTimeout(timer);
      expired.remove();
    }
  });
}

/** Asked for at every start, and done once. A phone that refuses it sends all the same when open. */
export const registerBackground = (): Promise<void> =>
  registerTaskAsync(BACKGROUND_TASK, { minimumInterval: EVERY_MINUTES }).catch(() => undefined);
