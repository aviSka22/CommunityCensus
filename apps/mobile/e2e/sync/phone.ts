/** The phone that the flows of the sending run on, and the app on it. */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';

import {
  adb,
  airplaneMode,
  followLog,
  openAddress,
  phoneSaid,
  screenNow,
  shell,
  type Log,
  type Reader,
} from '../adb.ts';
import { closeApp, restartPhone } from '../form/phone.ts';
import { middleOf, type Spot } from '../form/said.ts';

import { readOnPhone, type OnPhone } from './holdings.ts';

const XCRUN = process.env['XCRUN'] ?? 'xcrun';
const EXPLAIN = path.join(import.meta.dirname, '../../../../tools/phone/explain-failure');
/** Of a page that opens, with the app that may have to start for it. */
const PATIENCE_MS = Number(process.env['SYNC_PATIENCE_MS'] ?? 90_000);
/** The server's port in the address that the app was built with. */
const APP_PORT = 8443;

export interface Phone {
  /** The system ends the app, whatever it is doing. */
  end(appId: string): void;
  /** Off and on again, until its first screen can be used. */
  restart(): Promise<void>;
  /** Aeroplane mode. The iPhone simulator has none: there only the road to the server is cut. */
  network(isOn: boolean): void;
  /** Meanwhile adb may do everything. An emulator without Google's shop allows it. */
  asRoot<T>(act: () => Promise<T>): Promise<T>;
  /** Sets the clock so many milliseconds off the right time, and nothing puts it right but 0. */
  setClock(off: number): void;
  /** So far off the right time it is. */
  clock(): number;
  picture(file: string): void;
  /** After a flow that failed: what the phone shows and says goes into the log of the job. */
  explain(appId: string, serverFolder: string): void;
}

/** The running emulator. Its app finds the server at `port` of this machine. */
export function android(port: number): Phone {
  const reverse = () => adb(['reverse', `tcp:${APP_PORT}`, `tcp:${port}`]);
  reverse();
  /** It starts its side of the phone anew, and with it goes the road. */
  function become(who: 'root' | 'unroot'): void {
    adb([who]);
    adb(['wait-for-device']);
    reverse();
  }
  return {
    end: closeApp,
    async restart() {
      await restartPhone();
      reverse();
    },
    network: (isOn) => airplaneMode(!isOn),
    async asRoot(act) {
      become('root');
      try {
        if (`${shell('id -u')}`.trim() !== '0') throw new Error('adb cannot be root on this phone');
        return await act();
      } finally {
        // Root has room on a storage that is full for every app, and no flow has to think of that.
        become('unroot');
      }
    },
    setClock(off) {
      shell(`settings put global auto_time ${off === 0 ? 1 : 0}`);
      shell(`date -u ${asDateTakesIt(new Date(Date.now() + off))}`);
    },
    clock: () => Number(`${shell('date +%s')}`.trim()) * 1000 - Date.now(),
    picture: (file) => writeFileSync(file, adb(['exec-out', 'screencap', '-p'])),
    explain: (appId, serverFolder) =>
      void execFileSync(EXPLAIN, [appId, serverFolder], { stdio: 'inherit', timeout: 120_000 }),
  };
}

/** `122410302026.15`, which the `date` of every Android takes for 10:30:15 on 24 December 2026. */
function asDateTakesIt(time: Date): string {
  const [year = '', month, day, hour, minute, second] = time.toISOString().split(/[-T:.]/);
  return `${month}${day}${hour}${minute}${year}.${second}`;
}

const notHere = (): never => {
  throw new Error('the iPhone simulator has no such thing');
};

/** The simulator of this name. It shares this machine's own "localhost". */
export function iPhone(device: string, authority: string): Phone {
  const simctl = (verb: string, ...given: readonly string[]) =>
    execFileSync(XCRUN, ['simctl', verb, device, ...given], { timeout: 600_000 });
  return {
    end: (appId) => void simctl('terminate', appId),
    restart() {
      simctl('shutdown');
      simctl('boot');
      simctl('bootstatus', '-b');
      // `clearKeychain` resets the key store, and it seems with it the authorities that the
      // simulator was given: it reached the server until it started anew, and then no more.
      simctl('keychain', 'add-root-cert', authority);
      return Promise.resolve();
    },
    network: () => undefined,
    asRoot: notHere,
    setClock: notHere,
    clock: notHere,
    picture: (file) => void simctl('io', 'screenshot', file),
    // Maestro has said it: every step that can fail there is one of its own.
    explain: () => undefined,
  };
}

export interface App {
  /** What the phone holds. Starts the app where it is not running. */
  holdings(): Promise<OnPhone>;
  /** Enters twenty households. */
  enter(): Promise<void>;
  /** Sends what waits. Gives how the run ended, in the app's own word. */
  send(): Promise<string>;
  /**
   * Writes into the member's file, for the next start of the app, that a newer app has made it, that
   * it is one change behind, or that it is as this app makes it. Gives `6 to 7`: before, and now.
   */
  markStructure(as: 'newer' | 'older' | 'own'): Promise<string>;
  home(): void;
  /** The page with Sync now. */
  syncDetails(): void;
}

/** Opens pages of the app on the emulator by their addresses, and reads what they say to its log. */
export async function withApp<T>(appId: string, act: (app: App) => Promise<T>): Promise<T> {
  const log = followLog();
  try {
    return await act(opened(appId, log));
  } finally {
    log.stop();
  }
}

function opened(appId: string, log: Log): App {
  async function selfCheck<Said>(query: string, reader: () => Reader<Said>): Promise<Said> {
    const said = await log.open(`${appId}://self-check${query}`, appId, reader, PATIENCE_MS);
    if (said === null) throw new Error(`self-check did not show. The log says:\n${phoneSaid()}`);
    return said;
  }
  /** Lets the page do this, and gives what one line of its report says. */
  const letIt = (act: string, wanted: string) =>
    selfCheck(
      `?do=${act}`,
      () =>
        ([mark, line, ...value]) =>
          mark === 'check' && line === wanted ? value.join(' ') : null,
    );
  return {
    holdings: () => selfCheck('', readOnPhone),

    async enter() {
      const entered = await letIt('enter-households', 'records-entered');
      if (entered !== '20 of 20') throw new Error(`only ${entered} households were entered`);
    },
    send: () => letIt('send', 'sending-ending'),
    markStructure: (as) => letIt(`structure-${as}`, 'records-structure'),

    home: () => void openAddress(`${appId}:///`, appId),
    syncDetails: () => void openAddress(`${appId}:///sync-details`, appId),
  };
}

/** Where to press Sync now. It can be pressed once the app knows that there is a network. */
export function syncNow(): Spot {
  const last = Date.now() + PATIENCE_MS;
  do {
    const [button = ''] = /<node[^>]*resource-id="sync-now"[^>]*>/.exec(screenNow()) ?? [];
    const spot = middleOf('sync-now', button);
    if (spot !== null && button.includes(' enabled="true"')) return spot;
  } while (Date.now() < last);
  throw new Error('Sync now could not be pressed');
}

/**
 * A command takes long to begin on an old Android, and not every command as long as another. So
 * much later than a tap a kill has to set out, to fall in the same moment.
 */
export function headStart(appId: string): number {
  const usual = (command: string) => {
    const times = [1, 2, 3].map(() => {
      const began = performance.now();
      shell(command);
      return performance.now() - began;
    });
    return times.sort((a, b) => a - b)[1] ?? 0;
  };
  // Key 0 is no key, and there is no such app.
  return usual('input keyevent 0') - usual(`am force-stop ${appId}.none`);
}
