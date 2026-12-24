/** The waits of sync-protocol section 6, in seconds. After them, the longest again and again. */
const WAITS = [30, 120, 600] as const;
const LONGEST_WAIT = 3600;
/** A busy server is never left alone for longer than this at one time. */
const LONGEST_HOLD_MS = LONGEST_WAIT * 1000;

/** The time as the engine needs it. */
export interface EngineClock {
  /** The date and time of the phone, which its owner can change. */
  now(): Date;
  /** Milliseconds that only go forward, whatever is done to the clock. Waits are measured by them. */
  elapsed(): number;
  /** Calls back once, after so many milliseconds. Gives what calls it off. */
  after(milliseconds: number, act: () => void): () => void;
}

/** What outlives the app. */
export interface Waited {
  /** How many runs in a row have failed. */
  readonly step: number;
  /** Until when a busy server is left alone, on the phone's clock. */
  readonly heldUntil: string | null;
}

export interface SchedulerParts {
  readonly clock: EngineClock;
  /** From 0 to 1, anew at each call. It keeps a thousand phones from coming back together. */
  readonly chance: () => number;
  /** A wait is over. */
  readonly act: () => void;
}

/** When the next run comes by itself. It knows of runs only how they went. */
export interface Scheduler {
  /** In the wait that a busy server asked for. Whatever asks, no run starts before its end. */
  isHeld(): boolean;
  /** A run was asked for in that wait. One comes right after it. */
  askedWhileHeld(): void;
  /** Null where no run comes by itself. */
  nextAt(): string | null;
  waited(): Waited;
  /** As the app was left. */
  goOnFrom(waited: Waited): void;
  /** Something got through, or the network is another one: the first wait comes next. */
  beginAgain(): void;
  /** Nothing is waited for any more. */
  rest(): void;
  /** The run failed. `busySeconds`: how long the server wants to be left alone, if it said so. */
  failed(busySeconds: number | null): void;
  /** The phone itself has ended the run. After the first wait one comes, if none comes sooner. */
  stopped(): void;
  /** A run comes at this time, if none comes sooner. */
  comeAt(time: string): void;
  /** Timers run only while the app is open. */
  open(isOpen: boolean): void;
}

export const inWords = (date: Date): string => `${date.toISOString().slice(0, 19)}Z`;
/** A time to come. Never up to a second too early: the words know of no part of one. */
const toCome = (time: number): string => inWords(new Date(Math.ceil(time / 1000) * 1000));

interface Moment {
  /** By `elapsed`. */
  readonly at: number;
  /** The same on the phone's clock, only to be shown and to outlive the app. */
  readonly shown: string;
}

export function createScheduler({ clock, chance, act }: SchedulerParts): Scheduler {
  let step = 0;
  let next: Moment | null = null;
  let held: Moment | null = null;
  let isOpen = false;
  let callOff = (): void => undefined;

  const inFrom = (milliseconds: number): Moment => ({
    at: clock.elapsed() + milliseconds,
    shown: toCome(clock.now().getTime() + milliseconds),
  });
  /** The wait for a busy server, until it is over. */
  function hold(): Moment | null {
    if (held !== null && held.at <= clock.elapsed()) held = null;
    return held;
  }
  /** With a random part on top, of up to a fifth of its length. */
  const spread = (milliseconds: number): number => milliseconds * (1 + chance() / 5);

  function arm(): void {
    callOff();
    callOff = () => undefined;
    if (!isOpen || next === null) return;
    callOff = clock.after(Math.max(0, next.at - clock.elapsed()), () => {
      // The timers of an iPhone go by its clock, so they ring too early once that is put forward.
      if (next !== null && clock.elapsed() < next.at) return arm();
      next = null;
      act();
    });
  }

  function comeIn(milliseconds: number): void {
    const one = inFrom(milliseconds);
    if (next !== null && next.at <= one.at) return;
    next = one;
    arm();
  }

  function askedWhileHeld(): void {
    const now = hold();
    if (now !== null) comeIn(spread(now.at - clock.elapsed()));
  }

  return {
    isHeld: () => hold() !== null,
    askedWhileHeld,
    nextAt: () => next?.shown ?? null,
    waited: () => ({ step, heldUntil: hold()?.shown ?? null }),
    goOnFrom(waited) {
      step = Math.min(waited.step, WAITS.length);
      // How long the app was away, only the phone's clock can say. An end that is too far ahead was
      // written before that clock went back, and holds nothing. It was written in whole seconds.
      const left = Date.parse(waited.heldUntil ?? '') - clock.now().getTime();
      if (!(left > 0 && left < LONGEST_HOLD_MS + 1000)) return;
      held = inFrom(left);
      askedWhileHeld();
    },
    beginAgain() {
      step = 0;
    },
    rest() {
      next = null;
      arm();
    },
    failed(busySeconds) {
      const wait = WAITS[step] ?? LONGEST_WAIT;
      step = Math.min(step + 1, WAITS.length);
      if (busySeconds !== null) held = inFrom(Math.min(busySeconds * 1000, LONGEST_HOLD_MS));
      next = null;
      comeIn(spread(Math.max(wait, busySeconds ?? 0) * 1000));
    },
    stopped: () => comeIn(spread(WAITS[0] * 1000)),
    comeAt: (time) => comeIn(Math.max(0, Date.parse(time) - clock.now().getTime())),
    open(is) {
      isOpen = is;
      arm();
    },
  };
}
