/**
 * Takes the pictures of the screenshot matrix (PA-52) on a running Android emulator:
 *
 *   node e2e/screens/run.ts <profile>[,<profile>] <application id> <folder for the pictures>
 *
 * Each page is opened by its address. The probe in the app writes one line to the phone's log
 * when the page stands still, with its name and its counts; then the picture is taken. Fails
 * when a page did not show, when a count is not 0, or when the probe misses a planted fault.
 *
 * The profile `look` shows every page to its end. One that goes on below the display has more
 * pictures, `<name>.2.png` and so on, and one that was not seen whole is named, with what is in
 * none of them. That is no fault of the page.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { adb, followLog, losses, phoneSaid, shell, type Reader } from '../adb.ts';

import { addressOf, nameOf, PROFILES, verdict, type Profile } from './cells.ts';
import { formPages, PAGES } from './pages.ts';
import { restOf, type Phone, type Rest } from './to-the-end.ts';

const EVERY_PAGE = [...PAGES, ...formPages(path.join(import.meta.dirname, '../../../..'))];
/** The first page also waits for the app to start. */
const FIRST_MS = Number(process.env['SCREENS_FIRST_MS'] ?? 90_000);
const NEXT_MS = Number(process.env['SCREENS_NEXT_MS'] ?? 20_000);
/** After this many pages in a row that did not show, the app is not there any more. */
const GIVE_UP_AFTER = 3;

type ProfileName = keyof typeof PROFILES;
const isProfile = (name: string): name is ProfileName => Object.hasOwn(PROFILES, name);

interface Probed {
  readonly counts: readonly number[];
  readonly faults: readonly string[];
  /** Points of the page below the display. */
  readonly below: number;
}

/** What the probe says of a page: the texts that are cut or have a broken word, then its counts. */
function probed(name: string): Reader<Probed> {
  const faults: string[] = [];
  let below = 0;
  return ([mark, page, ...found]) => {
    if (page !== name) return null;
    if (mark === 'cut') faults.push(found.join(' '));
    if (mark === 'broken') faults.push(`a text of ${found.join(' letters, in lines of ')}`);
    if (mark === 'below') below = Number(found[0]);
    return mark === 'probe' ? { counts: found.map(Number), faults, below } : null;
  };
}

/** So many rows make a touch a drag. They do not move the page yet. */
const FIRST_STEP = 40;
/**
 * The phone for the rest of a page. The finger goes up in the middle of the display, because the
 * edges belong to the phone's own gestures. It rests before it lifts, and then moves once more to
 * where it is: Android takes the speed of a finger from its last moves, however long it rested
 * after them, and the page would run on. Only a move after the rest makes it forget them. Then the
 * page has time to come to rest. All of it is one command, so that the finger never stands for as
 * long as a long press.
 */
const phoneOf = ({ display }: Profile): Phone => ({
  picture: () => adb(['exec-out', 'screencap', '-p']),
  moveUp(from, rows) {
    const finger = (what: string, y: number) =>
      `input motionevent ${what} ${display.width / 2} ${Math.round(y)}`;
    const begin = from - FIRST_STEP;
    const steps = [0, 0.25, 0.5, 0.75, 1].map((part) => finger('MOVE', begin - rows * part));
    const lifts = ['MOVE', 'UP'].map((what) => finger(what, begin - rows));
    shell([finger('DOWN', from), ...steps, 'sleep 0.2', ...lifts, 'sleep 0.6'].join('; '));
  },
});

/** What of a page is in none of its pictures, by the ends of their names. */
const missingIn = ({ gaps }: Rest) =>
  gaps.length === 0
    ? 'the end in none'
    : `a gap before ${gaps.map((at) => `.${at + 2}`).join(', ')}`;

/** Whether every page of the profile showed, with nothing wrong. */
async function take(profileName: ProfileName, appId: string, folder: string): Promise<boolean> {
  const profile: Profile = PROFILES[profileName];
  const { display, shots, toTheEnd = false } = profile;
  const phone = phoneOf(profile);
  const all = [...shots(EVERY_PAGE)].sort((a, b) => a.phoneScale - b.phoneScale);
  const out = path.join(folder, profileName);
  mkdirSync(out, { recursive: true });

  shell(`wm size ${display.width}x${display.height}`);
  shell(`wm density ${display.density}`);
  const log = followLog();
  const wrong: string[] = [];
  const longer = { pages: 0, pictures: 0, notWhole: [] as string[] };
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
      const first = phone.picture();
      writeFileSync(path.join(out, `${name}.png`), first);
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
      if (!toTheEnd || said.below === 0) continue;
      const rest = restOf(first, (said.below * display.density) / 160, phone);
      rest.pictures.forEach((picture, at) =>
        writeFileSync(path.join(out, `${name}.${at + 2}.png`), picture),
      );
      longer.pages += 1;
      longer.pictures += rest.pictures.length;
      if (rest.isWhole) continue;
      longer.notWhole.push(`${name}: ${rest.pictures.length} more picture(s), ${missingIn(rest)}`);
    }
  } finally {
    log.stop();
    shell('settings put system font_scale 1.0');
    shell('wm size reset');
    shell('wm density reset');
  }
  console.log(`${profileName}: ${taken} of ${all.length} pages shown, ${wrong.length} wrong`);
  for (const line of wrong) console.log(`- ${line}`);
  if (toTheEnd) {
    const { pages, pictures, notWhole } = longer;
    console.log(`${profileName}: ${pages} pages go on below the display, in ${pictures} pictures`);
    console.log(`${profileName}: ${notWhole.length} pages were not seen whole`);
    for (const line of notWhole) console.log(`- ${line}`);
  }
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
