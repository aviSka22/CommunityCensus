import type { Auth, SignedIn } from '@/services/auth/auth';
import { openEntries, type PinEntry } from '@/services/auth/entries';
import type { EngineClock } from '@/services/sync/scheduler';
import type { Front } from '@/services/sync/triggers';
import { inTime } from '@/storage/key-manager';
import type { KeyStore, Random, Sha256 } from '@/storage/ports';

import { isPin, keepPin, requiredPinLength } from './pin';
import { LAST_TRY, waitAfter } from './tries';

/**
 * How long the three places stay open after an unlock (PA-36). The server has the same number in
 * its setting `unlock_open_minutes`, which no route sends: whoever changes one changes the other.
 */
export const OPEN_MS = 15 * 60 * 1000;

/**
 * Two who ask at the same time get one question. While it stands it takes every tap itself, so
 * whoever asks once more after this time has none before them, and gets another one.
 */
const ONE_QUESTION_MS = 3000;

/** `left`: the question was closed. `failed`: the phone could not ask, or takes no more tries now. */
export type PhoneAnswer = 'right' | 'left' | 'failed';

/** What the system's question says, in the member's language. */
export interface PhoneQuestion {
  readonly words: string;
  /** On the button that closes it, which an iPhone would otherwise write in English. */
  readonly cancel: string;
}

/** The phone's own lock. The app's own phone is `platform.ts`. */
export interface PhoneLock {
  /** Whether the phone has a screen lock, with or without a finger or a face beside it. */
  isSet(): Promise<boolean>;
  /** Puts the system's own question, which takes any of them. */
  ask(question: PhoneQuestion): Promise<PhoneAnswer>;
}

export interface LockClock extends EngineClock {
  /**
   * Milliseconds since the phone was started, over every end of the app. Nobody can set them.
   * The time in which the phone sleeps is not in them, so a wait can last longer.
   */
  sinceBoot(): Promise<number>;
}

/** How the three places open on this phone now. */
export type Standing =
  /** The phone has a lock of its own, and the app asks for no other. */
  | { readonly by: 'phone' }
  /** The app's PIN. While the wait runs, no try is taken. */
  | { readonly by: 'pin'; readonly length: number; readonly waitSeconds: number }
  /** There is no PIN yet, or the old one is forgotten: the member chooses one. */
  | { readonly by: 'new_pin' }
  /** After the last wrong try: only a sign-in with a code, and then a new PIN. */
  | { readonly by: 'code' };

export type PinAnswer = 'right' | 'wrong' | { readonly waitSeconds: number } | 'otp_only';

export interface AppLockParts {
  readonly keys: KeyStore;
  readonly auth: Pick<Auth, 'state' | 'subscribe' | 'onSignedIn' | 'installId'>;
  readonly phone: PhoneLock;
  readonly clock: LockClock;
  readonly front: Front;
  readonly random: Random;
  readonly sha256: Sha256;
  /** Of who is signed in, by the server's names. They say how long the PIN is. */
  readonly roles: () => readonly string[];
}

/**
 * The lock before a saved record, the Team tab and the area of the data team, and before nothing
 * else (PA-36). It knows nothing of a form, a draft or the sending, and none of them asks it.
 */
export interface AppLock {
  /** Whether the three places are open, followed through `subscribe`. */
  readonly isOpen: () => boolean;
  readonly subscribe: (listener: () => void) => () => void;
  /** Fails where the phone's key store does not answer. That never means that there is no PIN. */
  look(): Promise<Standing>;
  /** Asks for the finger, the face or the screen lock. */
  askPhone(question: PhoneQuestion): Promise<PhoneAnswer>;
  checkPin(pin: string): Promise<PinAnswer>;
  /** How many digits a new PIN of who is signed in has to have. */
  readonly pinLength: () => number;
  /**
   * The first PIN, the one after a forgotten one, or another one while the places are open. Gives
   * what opens them for who has just chosen it, once they have read that it is set.
   */
  setPin(pin: string): Promise<() => void>;
  /** The member signs in with a code because the PIN is forgotten. Nothing changes before that. */
  forget(): void;
  /** How often the member has unlocked since the app was started. A confirmation compares two. */
  readonly unlocks: () => number;
  /** For the test builds: the places close sooner than after 15 minutes, and never later. */
  closeAfter(milliseconds: number): void;
  /** From here on it hears of the sign-ins and of the time. Gives what ends that. */
  start(): () => void;
}

interface Unlock {
  readonly memberId: string;
  /** By the clock of the phone, and by the time that only goes forward. */
  readonly at: number;
  readonly elapsed: number;
}

export function createAppLock(parts: AppLockParts): AppLock {
  const { keys, auth, phone, clock, front, random, sha256, roles } = parts;
  const listeners = new Set<() => void>();
  let opened: Unlock | null = null;
  let openFor = OPEN_MS;
  let unlocks = 0;
  let unring = (): void => undefined;
  /** Who has said in this run of the app that the PIN is forgotten. */
  let forgetting: string | null = null;
  let asking: { readonly at: number; readonly answer: Promise<PhoneAnswer> } | null = null;
  /** One after the other: two tries at once would count as one. */
  let turn: Promise<unknown> = Promise.resolve();

  const tell = () => listeners.forEach((listener) => listener());

  /** Whichever of the two clocks says first that the time is over. One that was set back does too. */
  function isOpen(): boolean {
    if (opened === null || opened.memberId !== auth.state().memberId) return false;
    const gone = [clock.now().getTime() - opened.at, clock.elapsed() - opened.elapsed];
    return gone.every((milliseconds) => milliseconds >= 0 && milliseconds < openFor);
  }

  /** Tells of the end of the time. A phone can ring a little early, and is then asked once more. */
  function ring(): void {
    if (opened === null || !isOpen()) return tell();
    unring = clock.after(Math.max(1, openFor - (clock.elapsed() - opened.elapsed)), ring);
  }

  const unlockOf = (memberId: string): Unlock => ({
    memberId,
    at: clock.now().getTime(),
    elapsed: clock.elapsed(),
  });
  function open(unlock: Unlock): void {
    // Someone else has signed in while the question stood. It says nothing of them.
    if (unlock.memberId !== auth.state().memberId) return;
    unlocks += 1;
    unring();
    opened = unlock;
    ring();
    tell();
  }

  function close(): void {
    unring();
    opened = null;
    tell();
  }

  function inTurn<T>(work: () => Promise<T>): Promise<T> {
    const next = turn.then(work);
    turn = next.catch(() => undefined);
    return next;
  }

  function who(): string {
    const { memberId } = auth.state();
    if (memberId === null) throw new Error('Nobody is signed in.');
    return memberId;
  }

  /** What an earlier installation left does not count (activity 14). */
  const entries = () => openEntries(keys, auth.installId());
  const read = (memberId: string) => inTime(entries().readOf('pin', memberId));
  const write = (memberId: string, entry: PinEntry) =>
    inTime(entries().writeOf('pin', memberId, entry));

  /** What is left of the wait, in seconds. It is measured from the newest wrong try. */
  async function waitOf(memberId: string, entry: PinEntry): Promise<number> {
    const whole = waitAfter(entry.wrongTries);
    if (whole === 0) return 0;
    const now = await clock.sinceBoot();
    let from = entry.triedAt;
    if (now < from) {
      // The phone was started anew since, and the wait with it. Written down, or it would begin
      // once more when the phone has been on for as long as it was at that try.
      from = 0;
      await write(memberId, { ...entry, triedAt: from }).catch(() => undefined);
    }
    return Math.max(0, Math.ceil(whole - (now - from) / 1000));
  }

  async function standing(): Promise<Standing> {
    const memberId = who();
    const entry = await read(memberId);
    if (entry === null || entry.isForgotten) return { by: 'new_pin' };
    if (entry.wrongTries >= LAST_TRY) return { by: 'code' };
    return { by: 'pin', length: entry.length, waitSeconds: await waitOf(memberId, entry) };
  }

  async function check(pin: string): Promise<PinAnswer> {
    const memberId = who();
    const entry = await read(memberId);
    if (entry === null || entry.isForgotten) throw new Error('There is no PIN to compare with.');
    if (entry.wrongTries >= LAST_TRY) return 'otp_only';
    const waitSeconds = await waitOf(memberId, entry);
    if (waitSeconds > 0) return { waitSeconds };

    // Counted before it is compared: an app that is ended in between, or a phone that can write
    // nothing, gives nobody a try that does not count.
    const wrongTries = entry.wrongTries + 1;
    await write(memberId, { ...entry, wrongTries, triedAt: await clock.sinceBoot() });
    if (await isPin(pin, entry, sha256)) {
      // It is right, also where the phone cannot write that down.
      await write(memberId, { ...entry, wrongTries: 0 }).catch(() => undefined);
      forgetting = null;
      open(unlockOf(memberId));
      return 'right';
    }
    if (wrongTries >= LAST_TRY) return 'otp_only';
    const wait = waitAfter(wrongTries);
    return wait === 0 ? 'wrong' : { waitSeconds: wait };
  }

  const pinLength = () => requiredPinLength(roles());
  async function choose(pin: string): Promise<() => void> {
    const memberId = who();
    if (!/^\d+$/.test(pin) || pin.length !== pinLength()) {
      throw new Error('That is no PIN.');
    }
    const entry = await read(memberId);
    // Whoever holds the phone could otherwise put one of their own in its place.
    if (entry !== null && !entry.isForgotten && !isOpen()) {
      throw new Error('The PIN that is there comes first.');
    }
    const kept = await keepPin(pin, random, sha256);
    await write(memberId, { ...kept, wrongTries: 0, triedAt: 0, isForgotten: false });
    const unlock = unlockOf(memberId);
    return () => open(unlock);
  }

  /**
   * The member is who they say. The sign-in waits for this, and nothing here can fail it, nor hold
   * it up for long: what comes before it in the row can wait for a phone that never answers.
   */
  const signedIn = ({ memberId }: SignedIn): Promise<void> =>
    inTime(
      inTurn(async () => {
        const entry = await read(memberId);
        if (entry !== null) {
          const isForgotten =
            entry.isForgotten || forgetting === memberId || entry.wrongTries >= LAST_TRY;
          await write(memberId, { ...entry, wrongTries: 0, isForgotten });
        }
        forgetting = null;
      }),
    ).catch(() => undefined);

  async function ask(question: PhoneQuestion): Promise<PhoneAnswer> {
    const memberId = who();
    const answer = await phone.ask(question).catch((): PhoneAnswer => 'failed');
    if (answer === 'right') open(unlockOf(memberId));
    return answer;
  }

  return {
    isOpen,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    look: async () => ((await phone.isSet()) ? { by: 'phone' } : inTurn(standing)),
    askPhone(question) {
      if (asking !== null && clock.elapsed() - asking.at < ONE_QUESTION_MS) return asking.answer;
      const mine = { at: clock.elapsed(), answer: ask(question) };
      asking = mine;
      const done = () => {
        if (asking === mine) asking = null;
      };
      mine.answer.then(done, done);
      return mine.answer;
    },
    checkPin: (pin) => inTurn(() => check(pin)),
    pinLength,
    setPin: (pin) => inTurn(() => choose(pin)),
    forget() {
      forgetting = auth.state().memberId;
    },
    unlocks: () => unlocks,
    closeAfter(milliseconds) {
      openFor = Math.min(milliseconds, OPEN_MS);
      close();
    },
    start() {
      const stops = [
        auth.onSignedIn(signedIn),
        // Whoever comes next finds the places closed, and so does who comes back.
        auth.subscribe(() => {
          if (opened !== null && opened.memberId !== auth.state().memberId) close();
        }),
        // No timer of an app rings while the phone sleeps.
        front.onChange((isInFront) => {
          if (isInFront) tell();
        }),
      ];
      return () => {
        stops.forEach((stop) => stop());
        openFor = OPEN_MS;
        forgetting = null;
        close();
      };
    },
  };
}
