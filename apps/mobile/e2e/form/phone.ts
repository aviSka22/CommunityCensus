/** The running phone and the app on it, as the flows of the form need them. */
import { setTimeout as pause } from 'node:timers/promises';

import { adb, followLog, openAddress, screenNow, selfCheckPage, shell } from '../adb.ts';

import type { Held } from './kills.ts';
import { filledIn, heldIn, middleOf, timingIn, type Spot, type Timing } from './said.ts';

/** Of a page that opens, or a phone that starts. The app may have to start for the page. */
const PATIENCE_MS = Number(process.env['FORM_PATIENCE_MS'] ?? 90_000);
const LOOKS = 5;

export const closeApp = (appId: string) => shell(`am force-stop ${appId}`);

/** Opens pages of the app by their addresses, and reads what they write to the phone's log. */
export async function withApp<T>(appId: string, act: (app: App) => Promise<T>): Promise<T> {
  const log = followLog();
  async function open<Said>(page: string, read: (words: readonly string[]) => Said | null) {
    const said = await log.after(() => openAddress(`${appId}://${page}`, appId), read, PATIENCE_MS);
    if (said !== null) return said;
    const [name] = page.split('?');
    throw new Error(`${name} did not show. The log says:\n${log.recent()}`);
  }
  try {
    return await act({
      async held() {
        const timings: Timing[] = [];
        const held = await open(selfCheckPage(), (words) => {
          const timing = timingIn(words);
          if (timing !== null) timings.push(timing);
          return heldIn(words);
        });
        return { ...held, timings };
      },
      async fill(number, wanted) {
        const found = await open(`fill?household=${number}`, (words) => filledIn(words, number));
        if (found !== wanted) throw new Error(`the form of ${number} was ${found}, not ${wanted}`);
      },
    });
  } finally {
    log.stop();
  }
}
export interface App {
  /** What the store holds, and the times taken since the app started. */
  held(): Promise<Held & { readonly timings: readonly Timing[] }>;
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

/** Gives the milliseconds from before the first tap to after the second, by the phone's clock. */
export function tapTwice(spot: Spot): number {
  const said = shell(`date +%s%N; ${tapOn(spot)}; ${tapOn(spot)}; date +%s%N`);
  const [from = NaN, to = NaN] = `${said}`.trim().split(/\s+/).map(Number);
  return (to - from) / 1e6;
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
