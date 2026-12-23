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
 * Tags of the phone's log that tell how a page was opened: by Android first, and then by the app.
 * `liblog` says how many lines the phone itself has dropped.
 */
const ABOUT_PAGES = [
  'ActivityManager',
  'ActivityTaskManager',
  'wm_new_intent',
  'wm_on_paused_called',
  'wm_on_resume_called',
  'ReactNativeJS',
  'AndroidRuntime',
  'liblog',
].map((tag) => `${tag}:V`);
const BUFFERS = ['main', 'system', 'crash', 'events'].flatMap((buffer) => ['-b', buffer]);

/** The phone's own log of its pages, with the phone's times. */
const phoneLog = () =>
  `${adb(['logcat', '-d', ...BUFFERS, '-v', 'time', ...ABOUT_PAGES, '*:S'])}`.trimEnd().split('\n');
const endOf = (log: readonly string[]) => log.slice(-60).join('\n');
/** The names of what stands on the screen, and none of its words. */
const namesNow = () => [...screenNow().matchAll(/resource-id="([^"]+)"/g)].map(([, name]) => name);
/** For a page that did not show: the end of that log, and what stands there instead. */
export const phoneSaid = () => `${endOf(phoneLog())}\nOn the screen: ${namesNow().join(' ')}`;
/** Whether the app ended by itself, through an error or a signal. */
const hasDied = (appId: string, log: readonly string[]) =>
  log.some((line) => line.includes(`Process: ${appId},`) || line.includes(`Process ${appId} (`));

const wordsOf = (line: string) =>
  line
    .replace(/^.*\/ReactNativeJS\( *\d+\): /, '')
    .trim()
    .split(' ');

/** Takes the lines of one page, each as its words, and gives null until it has all that it needs. */
export type Reader<T> = (words: readonly string[]) => T | null;
interface Answer<T> {
  readonly said: T;
  /** It came only when the page said everything a second time. */
  readonly isAgain: boolean;
}

/**
 * The number of each address is another one than the last. The last may be of a driver that ran
 * before, and the app may still stand at its page.
 */
let links = Date.now();
const lost = { opened: 0, twice: [] as string[], late: [] as string[] };

/** What went astray between the driver and the app, for the end of the driver's report. */
export function losses(): string {
  const { opened, twice, late } = lost;
  return [
    `${twice.length} of ${opened} addresses were sent twice: the phone's log did not say that they opened`,
    ...twice.map((link) => `- ${link}`),
    `${late.length} answers did not come at once`,
    ...late.map((link) => `- ${link}`),
  ].join('\n');
}

export type Log = ReturnType<typeof followLog>;

/** Follows what the app writes to the phone's log, from now on. */
export function followLog() {
  adb(['logcat', '-c']);
  const log = spawn(ADB, ['logcat', '-v', 'raw', '-s', 'ReactNativeJS:V'], {
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  let heard: (line: string) => void = () => undefined;
  createInterface({ input: log.stdout }).on('line', (line) => heard(line));
  return {
    stop: () => log.kill(),
    /**
     * Opens a page by its address, and gives the first that a reader can make of what the page says.
     * Null when that does not come in time.
     *
     * The address has a number, and a page says `opened <number>` before all else, so that nothing
     * counts that belongs to another page. A line can be lost on its way, so after a silence the page
     * says everything `again` (`src/dev/to-driver.ts`). Only where the phone's own log has no such
     * first word after half of the time is the address itself lost, and sent once more. It is the
     * same one: should it have arrived after all, that changes nothing. After a crash nothing is sent
     * again, or the crash would pass for a lost address.
     */
    async open<T>(
      address: string,
      appId: string,
      reader: () => Reader<T>,
      patience: number,
    ): Promise<T | null> {
      // Else every page would be read from the phone's own log, after half of its time.
      if ((log.exitCode ?? log.signalCode) !== null) {
        throw new Error('adb logcat has ended by itself');
      }
      const last = Date.now() + patience;
      const number = `${(links += 1)}`;
      const link = `${address}${address.includes('?') ? '&' : '?'}n=${number}`;
      let read: Reader<T> | null = null;
      let hasOpened = false;
      const answer = new Promise<Answer<T>>((tell) => {
        heard = (line) => {
          const all = wordsOf(line);
          const isAgain = all[0] === 'again';
          const words = isAgain ? all.slice(1) : all;
          const [mark, page] = words;
          if (mark === 'opened') {
            read = page === number ? reader() : null;
            hasOpened ||= page === number;
          } else {
            const said = read?.(words) ?? null;
            if (said !== null) tell({ said, isAgain });
          }
        };
      });
      const until = (moment: number): Promise<Answer<T> | null> => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const silence = new Promise<null>((tell) => {
          timer = setTimeout(() => tell(null), moment - Date.now());
        });
        return Promise.race([answer, silence]).finally(() => clearTimeout(timer));
      };
      try {
        lost.opened += 1;
        openAddress(link, appId);
        const first = await until(last - patience / 2);
        if (first !== null && !first.isAgain) return first.said;
        const own = phoneLog();
        if (first === null) own.forEach((line) => heard(line));
        const isLost = first === null && !hasOpened && !hasDied(appId, own);
        (isLost ? lost.twice : lost.late).push(link);
        const what = isLost ? 'is sent again' : 'did not answer at once';
        process.stderr.write(`${link} ${what}. The phone's log says:\n${endOf(own)}\n`);
        if (isLost) openAddress(link, appId);
        return (first ?? (await until(last)))?.said ?? null;
      } finally {
        heard = () => undefined;
      }
    },
  };
}
