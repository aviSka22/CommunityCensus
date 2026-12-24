import type { Engine, OpenHouseholds } from './engine';
import type { Run } from './sender';

/** Whether the app is before somebody. A phone also starts it in the background, for a moment. */
export interface Front {
  isInFront(): boolean;
  /** Calls back each time that it is brought there or left. */
  onChange(listener: (isInFront: boolean) => void): () => void;
}

/** What is open, and when that changes. */
export interface Opening extends Pick<OpenHouseholds, 'records'> {
  /** The first gate has looked at this phone, whatever it found. */
  readonly hasLooked: () => boolean;
  readonly subscribe: (listener: () => void) => () => void;
}

export interface TriggerParts {
  readonly engine: Pick<Engine, 'run' | 'follow' | 'inFront' | 'whenIdle'>;
  readonly open: Opening;
  readonly front: Front;
  /** Calls back each time that the phone is on a network again, or on another one. */
  readonly onNetwork: (listener: () => void) => () => void;
}

export interface Triggers {
  /** From here on runs start by themselves. Gives what ends that. */
  start(): () => void;
  /** Null where a run is under way, a busy server is to be left alone, or nothing is open. */
  syncNow(): Promise<Run | null>;
  /** A push has arrived (S41). */
  onPush(): Promise<Run | null>;
  /** The phone has given the app a moment in the background, which `budget` ends. */
  inBackground(budget: AbortSignal): Promise<Run | null>;
}

const ended = (signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    if (signal.aborted) resolve();
    else signal.addEventListener('abort', () => resolve(), { once: true });
  });

/**
 * What starts a run (sync-protocol, section 6): the app that is opened or brought to the front, a
 * Save, a network that is back or is another one, Sync now, a push and the background. The waits
 * after a failure are the engine's own.
 */
export function createTriggers({ engine, open, front, onNetwork }: TriggerParts): Triggers {
  return {
    syncNow: () => engine.run('sync_now'),
    onPush: () => engine.run('push'),
    async inBackground(budget) {
      const run = await engine.run('background', budget);
      // The phone stops the app as soon as this is over. So another run that is under way, as after
      // a change of the network, is waited for.
      await Promise.race([engine.whenIdle(), ended(budget)]);
      return run;
    },

    start() {
      /** Undefined before the gate has looked, and null where nobody's file is open. */
      let followed: ReturnType<OpenHouseholds['records']> | undefined;
      let leave = (): void => undefined;

      function follow(): void {
        const records = open.hasLooked() ? open.records() : undefined;
        if (records === followed) return;
        followed = records;
        leave();
        const stop = records?.subscribe((what) => {
          if (what === 'saved') void engine.run('saved');
        });
        leave = () => void stop?.();
        // The request of the member before ends at once: this one's households go first.
        engine.follow();
        // The app was opened, or a member has signed in. In the background nobody has done either.
        if (records !== undefined && front.isInFront()) void engine.run('opened');
      }

      const stops = [
        open.subscribe(follow),
        front.onChange((isInFront) => {
          void engine.inFront(isInFront);
          if (isInFront) void engine.run('opened');
        }),
        onNetwork(() => void engine.run('network')),
      ];
      // An app that nobody has before them was not left just now either.
      if (front.isInFront()) void engine.inFront(true);
      follow();
      return () => {
        leave();
        stops.forEach((stop) => stop());
      };
    },
  };
}
