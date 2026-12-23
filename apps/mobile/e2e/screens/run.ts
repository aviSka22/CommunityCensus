/**
 * Takes the pictures of the screenshot matrix (PA-52) on a running Android emulator:
 *
 *   node e2e/screens/run.ts <profile>[,<profile>] <application id> <folder for the pictures>
 *
 * Each page is opened by its address. The probe in the app writes one line to the phone's log
 * when the page stands still, with its name and its counts; then the picture is taken. Fails
 * when a page did not show, when a count is not 0, or when the probe misses a planted fault.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { adb, followLog, losses, phoneSaid, shell, type Reader } from '../adb.ts';

import { addressOf, nameOf, PROFILES, verdict } from './cells.ts';
import { formPages, PAGES } from './pages.ts';

const EVERY_PAGE = [...PAGES, ...formPages(path.join(import.meta.dirname, '../../../..'))];
/** The first page also waits for the app to start. */
const FIRST_MS = Number(process.env['SCREENS_FIRST_MS'] ?? 90_000);
const NEXT_MS = Number(process.env['SCREENS_NEXT_MS'] ?? 20_000);
/** After this many pages in a row that did not show, the app is not there any more. */
const GIVE_UP_AFTER = 3;

type ProfileName = keyof typeof PROFILES;
const isProfile = (name: string): name is ProfileName => Object.hasOwn(PROFILES, name);

/** What the probe says of a page: the texts that are cut or have a broken word, then its counts. */
function probed(name: string): Reader<{ counts: readonly number[]; faults: readonly string[] }> {
  const faults: string[] = [];
  return ([mark, page, ...found]) => {
    if (page !== name) return null;
    if (mark === 'cut') faults.push(found.join(' '));
    if (mark === 'broken') faults.push(`a text of ${found.join(' letters, in lines of ')}`);
    return mark === 'probe' ? { counts: found.map(Number), faults } : null;
  };
}

/** Whether every page of the profile showed, with nothing wrong. */
async function take(profileName: ProfileName, appId: string, folder: string): Promise<boolean> {
  const { display, shots } = PROFILES[profileName];
  const all = [...shots(EVERY_PAGE)].sort((a, b) => a.phoneScale - b.phoneScale);
  const out = path.join(folder, profileName);
  mkdirSync(out, { recursive: true });

  shell(`wm size ${display.width}x${display.height}`);
  shell(`wm density ${display.density}`);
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
      const said = await log.open(
        addressOf(shot, appId),
        appId,
        () => probed(name),
        starts ? FIRST_MS : NEXT_MS,
      );
      writeFileSync(path.join(out, `${name}.png`), adb(['exec-out', 'screencap', '-p']));
      if (said === null) {
        silent += 1;
        wrong.push(`${name}: did not show`);
        console.error(`${name}: did not show; the phone's log says:\n${phoneSaid()}`);
        if (silent === GIVE_UP_AFTER) break;
        continue;
      }
      silent = 0;
      taken += 1;
      const found = verdict(shot, said.counts);
      if (found !== null) wrong.push([`${name}: ${found}`, ...said.faults].join('\n    '));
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
  console.log(losses());
  return right ? 0 : 1;
}

process.exitCode = await main();
