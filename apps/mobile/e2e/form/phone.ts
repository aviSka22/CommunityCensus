/** The running phone and the app on it, as the flows of the form need them. */
import { setTimeout as pause } from 'node:timers/promises';

import { adb, followLog, phoneSaid, screenNow, shell, type Reader } from '../adb.ts';

import type { Held } from './kills.ts';
import {
  filledIn,
  flagsIn,
  heldIn,
  measuredIn,
  middleOf,
  ranFor,
  timingIn,
  type Spot,
  type Timing,
} from './said.ts';

/** Of a page that opens, or a phone that starts. The app may have to start for the page. */
const PATIENCE_MS = Number(process.env['FORM_PATIENCE_MS'] ?? 90_000);
/** Ten households through the pages of the form, by the app's own hand. */
const MEASURING_MS = PATIENCE_MS * 4;
const LOOKS = 5;

export const closeApp = (appId: string) => shell(`am force-stop ${appId}`);

/** Opens pages of the app by their addresses, and reads what they write to the phone's log. */
export async function withApp<T>(appId: string, act: (app: App) => Promise<T>): Promise<T> {
  const log = followLog();
  async function open<Said>(page: string, reader: () => Reader<Said>, patience = PATIENCE_MS) {
    const said = await log.open(`${appId}://${page}`, appId, reader, patience);
    if (said !== null) return said;
    const [name] = page.split('?');
    throw new Error(`${name} did not show. The log says:\n${phoneSaid()}`);
  }
  /** The times stand in the log before what is held. */
  function reading(): Reader<Holds> {
    const timings: Timing[] = [];
    return (words) => {
      const timing = timingIn(words);
      if (timing !== null) timings.push(timing);
      const held = heldIn(words);
      return held === null ? null : { ...held, timings };
    };
  }
  /** What the screen says before it has entered them is of the time before. */
  function measuring(): Reader<Measured> {
    const read = reading();
    let entered: string | null = null;
    return (words) => {
      if (entered === null) {
        entered = measuredIn(words);
        return null;
      }
      const holds = read(words);
      return holds === null ? null : { ...holds, entered };
    };
  }
  try {
    return await act({
      held: () => open('self-check', reading),
      measured: () => open('self-check?do=measure-form', measuring, MEASURING_MS),
      flags: () => open('self-check', () => flagsIn),
      async fill(number, wanted) {
        const page = `fill?household=${number}`;
        const found = await open(page, () => (words) => filledIn(words, number));
        if (found !== wanted) throw new Error(`the form of ${number} was ${found}, not ${wanted}`);
      },
    });
  } finally {
    log.stop();
  }
}
interface Holds extends Held {
  /** Taken since the app started. */
  readonly timings: readonly Timing[];
}
interface Measured extends Holds {
  /** `10 of 10`. */
  readonly entered: string;
}
export interface App {
  /** What the store holds. */
  held(): Promise<Holds>;
  /** Lets the app enter a family of five through its pages, and says how often. */
  measured(): Promise<Measured>;
  /** What the bytes of the newest household say of the checks that were passed in it. */
  flags(): Promise<string>;
  /**
   * Leads to Review with the answers of synthetic household `number`. They are given now, or they
   * were kept since the last time, whichever is `wanted`.
   */
  fill(number: number, wanted: 'filled' | 'kept'): Promise<void>;
}

/** Where to tap for what has this `testID`. Looks again while the screen still changes. */
export function spotOf(testID: string): Spot {
  for (let look = 0; look < LOOKS; look += 1) {
    const spot = middleOf(testID, screenNow());
    if (spot !== null) return spot;
  }
  throw new Error(`"${testID}" was not in sight`);
}

const tapOn = ({ x, y }: Spot) => `input tap ${x} ${y}`;
export const tap = (spot: Spot) => shell(tapOn(spot));

/** Until the phone has seen the finger of its own `monkey`, which newer ones plug in as a device. */
const READY_MS = 1000;
/**
 * Taps a second time so long after the first. Gives the milliseconds from before the first tap to
 * after the second, by the phone's clock.
 *
 * Both taps come from one program that has started before. With a program for each, a busy phone
 * takes longer to start the second than a double tap may last.
 */
export function tapTwice({ x, y }: Spot, gap: number): number {
  const tapAgain = `Tap(${x},${y})`;
  const steps = [`UserWait(${READY_MS})`, tapAgain, `UserWait(${gap})`, tapAgain];
  const script = ['linebyline', 'start data >>', ...steps].join('\\n');
  const file = '/data/local/tmp/taps';
  const said = `${shell(`printf '${script}\\n' >${file}; monkey -f ${file} 1 2>&1 || true`)}`;
  const took = ranFor(said);
  if (took === null) throw new Error(`the two taps failed. The phone says:\n${said}`);
  return took - READY_MS;
}

/** Kills the app so long after the tap, or before it where `wait` is below 0. */
export function tapAndKill(appId: string, spot: Spot, wait: number) {
  const [first, second] = [-wait, wait].map((ms) => (Math.max(0, ms) / 1000).toFixed(3));
  const both = [`(sleep ${first}; ${tapOn(spot)})`, `(sleep ${second}; am force-stop ${appId})`];
  shell(`${both.join(' & ')} & wait`);
}

/** What the phone says of its user until everything is open to them. */
const LOCKED = /BOOTING|RUNNING_LOCKED|RUNNING_UNLOCKING|not started/;

/**
 * Turns the phone off and on, and waits until its first screen can be used. An app reads nothing
 * of its own before the phone's user is unlocked, which comes some seconds after the start.
 */
export async function restartPhone() {
  const run = () => `${shell('cat /proc/sys/kernel/random/boot_id')}`.trim();
  const before = run();
  const isUp = () => {
    try {
      return (
        run() !== before &&
        `${shell('getprop sys.boot_completed')}`.trim() === '1' &&
        !LOCKED.test(`${shell('am get-started-user-state 0 2>&1 || true')}`)
      );
    } catch {
      return false; // Nobody answers in between.
    }
  };
  adb(['reboot']);
  const last = Date.now() + PATIENCE_MS * 2;
  while (!isUp()) {
    if (Date.now() > last) throw new Error('the phone did not start again');
    await pause(500);
  }
  shell('input keyevent 82'); // The first screen, without a code, lets go at Menu.
}
