import type { EngineClock } from '../scheduler';

/** The phone's clock, and the time that has gone by, which nobody can change. */
export const phoneClock: EngineClock = {
  now: () => new Date(),
  elapsed: () => performance.now(),
  after(milliseconds, act) {
    const timer = setTimeout(act, milliseconds);
    return () => clearTimeout(timer);
  },
};
