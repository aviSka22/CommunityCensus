/**
 * Takes the pictures of the screenshot matrix (PA-52) on a running Android emulator:
 *
 *   node e2e/screens/run.ts <profile>[,<profile>] <application id> <folder for the pictures>
 *
 * Each page is opened by its address. The probe in the app writes one line to the phone's log
 * when the page stands still, with its name and its counts; then the picture is taken. Fails
 * when a page did not show, when a count is not 0, or when the probe misses a planted fault.
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';

import { addressOf, nameOf, PROFILES, verdict } from './cells.ts';
import { PAGES } from './pages.ts';

/** The first page also waits for the app to start. */
const FIRST_MS = Number(process.env['SCREENS_FIRST_MS'] ?? 90_000);
const NEXT_MS = Number(process.env['SCREENS_NEXT_MS'] ?? 20_000);
/** After this many pages in a row that did not show, the app is not there any more. */
const GIVE_UP_AFTER = 3;

const ADB = process.env['ADB'] ?? 'adb';
const adb = (...args: string[]): Buffer =>
  execFileSync(ADB, args, { maxBuffer: 64 * 1024 * 1024, timeout: 60_000 });
const shell = (command: string) => adb('shell', command);

/** Follows the phone's log. A line of the probe answers whoever waits for that page. */
function followLog() {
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
    /** The counts of the page, or null when it does not show in time. */
    async countsOf(name: string, open: () => void, patience: number): Promise<number[] | null> {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const counts = new Promise<number[] | null>((tell) => {
        heard = (line) => {
          const [mark, page, ...found] = line.trim().split(' ');
          if (mark === 'probe' && page === name) tell(found.map(Number));
        };
        timer = setTimeout(() => tell(null), patience);
      });
      open();
      return counts.finally(() => {
        clearTimeout(timer);
        heard = () => undefined;
      });
    },
  };
}

type ProfileName = keyof typeof PROFILES;
const isProfile = (name: string): name is ProfileName => Object.hasOwn(PROFILES, name);

/** Whether every page of the profile showed, with nothing wrong. */
async function take(profileName: ProfileName, appId: string, folder: string): Promise<boolean> {
  const { display, shots } = PROFILES[profileName];
  const all = [...shots(PAGES)].sort((a, b) => a.phoneScale - b.phoneScale);
  const out = path.join(folder, profileName);
  mkdirSync(out, { recursive: true });

  shell(`wm size ${display.width}x${display.height}`);
  shell(`wm density ${display.density}`);
  adb('logcat', '-c');
  const log = followLog();
  const wrong: string[] = [];
  let scale: number | null = null;
  let silent = 0;
  let taken = 0;
  try {
    for (const shot of all) {
      const name = nameOf(shot);
      const starts = scale !== shot.phoneScale;
      if (starts) {
        scale = shot.phoneScale;
        shell(`settings put system font_scale ${scale}.0`);
        shell(`am force-stop ${appId}`);
      }
      const open = () =>
        shell(`am start -a android.intent.action.VIEW -d '${addressOf(shot, appId)}' ${appId}`);
      const counts = await log.countsOf(name, open, starts ? FIRST_MS : NEXT_MS);
      writeFileSync(path.join(out, `${name}.png`), adb('exec-out', 'screencap', '-p'));
      if (counts === null) {
        silent += 1;
        wrong.push(`${name}: did not show`);
        console.error(`${name}: did not show; the phone's log says:\n${log.recent()}`);
        if (silent === GIVE_UP_AFTER) break;
        continue;
      }
      silent = 0;
      taken += 1;
      const found = verdict(shot, counts);
      if (found !== null) wrong.push(`${name}: ${found}`);
    }
  } finally {
    log.stop();
    shell('settings put system font_scale 1.0');
    shell('wm size reset');
    shell('wm density reset');
  }
  console.log(`${profileName}: ${taken} of ${all.length} pages shown, ${wrong.length} wrong`);
  for (const line of wrong) console.log(`- ${line}`);
  return wrong.length === 0 && taken === all.length;
}

async function main(): Promise<number> {
  const [names = '', appId = '', folder = ''] = process.argv.slice(2);
  const profiles = names.split(',');
  if (!profiles.every(isProfile) || appId === '' || folder === '') {
    const known = Object.keys(PROFILES).join('|');
    console.error(`usage: run.ts <${known}>[,...] <application id> <folder>`);
    return 2;
  }
  let right = true;
  // Also after a profile that failed, so that one run shows everything that is wrong.
  for (const profile of profiles) right = (await take(profile, appId, folder)) && right;
  return right ? 0 : 1;
}

process.exitCode = await main();
