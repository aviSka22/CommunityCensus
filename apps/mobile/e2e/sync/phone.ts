/** The phone that the flows of the sending run on, and the app on it. */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';

import { adb, followLog, openAddress, screenNow, selfCheckPage, shell, type Log } from '../adb.ts';
import { closeApp, restartPhone } from '../form/phone.ts';
import { middleOf, type Spot } from '../form/said.ts';

import { readOnPhone, type OnPhone } from './holdings.ts';

const AIRPLANE = path.join(import.meta.dirname, '../../../../tools/phone/airplane');
const XCRUN = process.env['XCRUN'] ?? 'xcrun';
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
  picture(file: string): void;
}

/** The running emulator. Its app finds the server at `port` of this machine. */
export function android(port: number): Phone {
  const reverse = () => adb(['reverse', `tcp:${APP_PORT}`, `tcp:${port}`]);
  reverse();
  return {
    end: closeApp,
    async restart() {
      await restartPhone();
      reverse();
    },
    network: (isOn) =>
      void execFileSync(AIRPLANE, [isOn ? 'off' : 'on'], { stdio: 'inherit', timeout: 60_000 }),
    picture: (file) => writeFileSync(file, adb(['exec-out', 'screencap', '-p'])),
  };
}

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
    picture: (file) => void simctl('io', 'screenshot', file),
  };
}

export interface App {
  /** What the phone holds. Starts the app where it is not running. */
  holdings(): Promise<OnPhone>;
  /** Enters the twenty households of the fixture. */
  enter(): Promise<void>;
  home(): void;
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
  async function selfCheck<Said>(
    query: string,
    read: (words: readonly string[]) => Said | null,
  ): Promise<Said> {
    const link = `${appId}://${selfCheckPage(query)}`;
    const said = await log.after(() => openAddress(link, appId), read, PATIENCE_MS);
    if (said === null) throw new Error(`self-check did not show. The log says:\n${log.recent()}`);
    return said;
  }
  return {
    holdings: () => selfCheck('', readOnPhone()),

    async enter() {
      const entered = await selfCheck('do=enter-households&', ([mark, line, ...value]) =>
        mark === 'check' && line === 'records-entered' ? value.join(' ') : null,
      );
      if (entered !== '20 of 20') throw new Error(`only ${entered} households were entered`);
    },

    home: () => void openAddress(`${appId}:///`, appId),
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
