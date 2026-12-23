/** The running emulator, for the drivers of the flows. */
import { execFileSync, spawn } from 'node:child_process';
import path from 'node:path';
import { createInterface } from 'node:readline';

const ADB = process.env['ADB'] ?? 'adb';

/** One command of `adb`, with a minute for it unless it needs more. */
export const adb = (args: readonly string[], patience = 60_000): Buffer =>
  execFileSync(ADB, args, { maxBuffer: 64 * 1024 * 1024, timeout: patience });
export const shell = (command: string) => adb(['shell', command]);

const AIRPLANE = path.join(import.meta.dirname, '../../../tools/phone/airplane');
/** By the script that knows how an old Android takes it. */
export const airplaneMode = (isOn: boolean) =>
  void execFileSync(AIRPLANE, [isOn ? 'on' : 'off'], { stdio: 'inherit', timeout: 60_000 });

/**
 * What stands on the screen now, or nothing while it still moves. Through a file, because
 * Android 7 writes it nowhere else.
 */
const SCREEN = '/data/local/tmp/window.xml';
const LOOK = `rm -f ${SCREEN}; uiautomator dump ${SCREEN} >/dev/null 2>&1`;
export const screenNow = () => `${shell(`${LOOK}; cat ${SCREEN} 2>/dev/null || true`)}`;

/** Opens a page of the app by its address, and starts the app when it is not running. */
export const openAddress = (address: string, appId: string) =>
  shell(`am start -a android.intent.action.VIEW -d '${address}' ${appId}`);

/**
 * The self-check screen reads again only where the link is another one than the last. The last may
 * be of a flow that ran before.
 */
let links = Date.now();
export const selfCheckPage = (query = '') => `self-check?${query}n=${(links += 1)}`;

export type Log = ReturnType<typeof followLog>;

/** Follows what the app writes to the phone's log, from now on. */
export function followLog() {
  adb(['logcat', '-c']);
  const log = spawn(ADB, ['logcat', '-v', 'raw', '-s', 'ReactNativeJS:V', 'AndroidRuntime:E'], {
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const recent: string[] = [];
  let heard: (line: string) => void = () => undefined;
  createInterface({ input: log.stdout }).on('line', (line) => {
    recent.push(line);
    if (recent.length > 40) recent.shift();
    heard(line);
  });
  return {
    recent: () => recent.splice(0).join('\n'),
    stop: () => log.kill(),
    /**
     * Does something, and gives what `read` makes of the first line that it can read after that.
     * Null when no such line comes in time.
     */
    async after<T>(
      act: () => void,
      read: (words: readonly string[]) => T | null,
      patience: number,
    ): Promise<T | null> {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const found = new Promise<T | null>((tell) => {
        heard = (line) => {
          const made = read(line.trim().split(' '));
          if (made !== null) tell(made);
        };
        timer = setTimeout(() => tell(null), patience);
      });
      act();
      return found.finally(() => {
        clearTimeout(timer);
        heard = () => undefined;
      });
    },
  };
}
