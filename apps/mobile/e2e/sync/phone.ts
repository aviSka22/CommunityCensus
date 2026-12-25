/** The emulator that the flows of the sending run on, and the app on whichever phone it is. */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';

import {
  adb,
  airplaneMode,
  emulator,
  followLog,
  screenNow,
  shell,
  type Log,
  type Reader,
  type Speaking,
} from '../adb.ts';
import { closeApp, restartPhone } from '../form/phone.ts';
import { middleOf, type Spot } from '../form/said.ts';

import { readOnPhone, type OnPhone } from './holdings.ts';

const EXPLAIN = path.join(import.meta.dirname, '../../../../tools/phone/explain-failure');
/** Of a page that opens, with the app that may have to start for it. */
const PATIENCE_MS = Number(process.env['SYNC_PATIENCE_MS'] ?? 90_000);
/** The server's port in the address that the app was built with. */
const APP_PORT = 8443;

export interface Phone {
  /** How its app is opened and heard. */
  readonly speaking: Speaking;
  /**
   * The number of the app's process, for a signal from this machine: the simulator runs its apps
   * here. Null for the emulator, whose app only adb can reach.
   */
  readonly process: (() => number) | null;
  /** The system ends the app, whatever it is doing. */
  end(appId: string): void;
  /** Off and on again, until its first screen can be used. */
  restart(): Promise<void>;
  /** Once more, after `fresh` has cleared the key store: an iPhone keeps there whom it trusts. */
  trustTheServer(): void;
  /** Aeroplane mode. The iPhone simulator has none: there only the road to the server is cut. */
  network(isOn: boolean): void;
  /** Waits until the phone answers again, and makes its road to the server anew. */
  comeBack(): void;
  /**
   * Runs a command that may do everything, and gives what it says. An emulator without Google's shop
   * allows it. adb itself stays as it is: it would start anew as root, and the phone goes away then.
   */
  asRoot(command: string): string;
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
  function asRoot(command: string): string {
    if (command.includes("'")) throw new Error(`a quote would end the command: ${command}`);
    return `${shell(`su root sh -c '${command}'`)}`.trim();
  }
  return {
    speaking: emulator,
    process: null,
    end: closeApp,
    async restart() {
      await restartPhone();
      reverse();
    },
    // Its build of the app trusts the server by itself.
    trustTheServer: () => undefined,
    network: (isOn) => airplaneMode(!isOn),
    comeBack() {
      adb(['wait-for-device'], PATIENCE_MS);
      reverse();
    },
    asRoot,
    setClock(off) {
      shell(`settings put global auto_time ${off === 0 ? 1 : 0}`);
      asRoot(`date -u ${asDateTakesIt(new Date(Date.now() + off))}`);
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

export interface App {
  /** What the phone holds. Starts the app where it is not running. */
  holdings(): Promise<OnPhone>;
  /** Enters twenty households. */
  enter(): Promise<void>;
  /** Sends what waits. Gives how the run ended, in the app's own word. */
  send(): Promise<string>;
  /** The same, and waits for nothing. */
  beginToSend(): void;
  /**
   * Writes into the member's file, for the next start of the app, that a newer app has made it, that
   * it is one change behind, or that it is as this app makes it. With `before` that change is taken
   * back in it, so that the file is one that the app before has left (S17). Gives `6 to 7`: what
   * stood there, and what does now.
   */
  markStructure(as: 'newer' | 'older' | 'own' | 'before'): Promise<string>;
  home(): void;
  /** The page with Sync now. */
  syncDetails(): void;
}

/** Opens pages of the app by their addresses, and reads what they say to the log of the phone. */
export async function withApp<T>(
  { appId, phone }: { readonly appId: string; readonly phone: Phone },
  act: (app: App) => Promise<T>,
): Promise<T> {
  const log = followLog(phone.speaking);
  try {
    return await act(opened(appId, phone.speaking, log));
  } finally {
    log.stop();
  }
}

function opened(appId: string, phone: Speaking, log: Log): App {
  async function selfCheck<Said>(query: string, reader: () => Reader<Said>): Promise<Said> {
    const said = await log.open(`${appId}://self-check${query}`, appId, reader, PATIENCE_MS);
    if (said === null) throw new Error(`self-check did not show. The log says:\n${phone.said()}`);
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
    beginToSend: () => log.openOnly(`${appId}://self-check?do=send`, appId),
    markStructure: (as) => letIt(`structure-${as}`, 'records-structure'),

    home: () => phone.open(`${appId}:///`, appId),
    syncDetails: () => phone.open(`${appId}:///sync-details`, appId),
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
