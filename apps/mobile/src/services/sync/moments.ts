import type { Trigger } from './events';

/** Why the server is asked what it knows of this phone, beside the households (PA-33). */
export type CheckinMoment = 'opened' | 'sync_now' | 'newer_epoch' | 'push' | 'daily';

/** Back after less than this, the app asks the server for nothing new. */
const AWAY_MS = 5 * 60 * 1000;
/** A day in India begins five and a half hours before that of UTC. */
const INDIA_MS = 330 * 60 * 1000;

export const dayInIndia = (time: string | number): string =>
  new Date(new Date(time).getTime() + INDIA_MS).toISOString().slice(0, 10);

/**
 * When a check-in is due. The households always go first, so one that is due waits for a run in
 * which they did. One check-in does for every moment that has come before it.
 */
export interface Moments {
  /** Something that starts a run has come, whether or not one is under way. */
  heard(trigger: Trigger): void;
  /** The app has been left. */
  left(at: string): void;
  /**
   * A receipt has told of a newer ledger. This stands in the place of any other moment that has come,
   * because it alone is one for everybody who has a file on the phone (PA-68).
   */
  newerLedger(): void;
  /** From the background, once a day, and only while no household waits. */
  comeDaily(lastCheckinAt: string | undefined): void;
  due(): CheckinMoment | null;
  /** It is made now. One that fails waits for the next moment. */
  take(): CheckinMoment | null;
}

/** `leftAt`: when the member was last seen to leave the app. Nobody may know it. */
export function createMoments(now: () => number, leftAt: string | undefined): Moments {
  /** Null from the moment on that the member is back. */
  let away: { readonly since: string | undefined } | null = { since: leftAt };
  let due: CheckinMoment | null = null;

  function isBackAfterLong(): boolean {
    if (away === null) return false;
    const gone = now() - Date.parse(away.since ?? '');
    away = null;
    // It was long also where the phone cannot tell: no time stands there, or one that is to come.
    return !(gone >= 0 && gone < AWAY_MS);
  }

  return {
    heard(trigger) {
      if (trigger === 'sync_now' || trigger === 'push') due ??= trigger;
      if (trigger === 'opened' && isBackAfterLong()) due ??= 'opened';
    },
    left(at) {
      away = { since: at };
    },
    newerLedger() {
      due = 'newer_epoch';
    },
    comeDaily(lastCheckinAt) {
      if (lastCheckinAt !== undefined && dayInIndia(lastCheckinAt) === dayInIndia(now())) return;
      due ??= 'daily';
    },
    due: () => due,
    take() {
      const taken = due;
      due = null;
      return taken;
    },
  };
}
