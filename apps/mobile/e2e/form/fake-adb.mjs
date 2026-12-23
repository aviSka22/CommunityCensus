#!/usr/bin/env node
/** Stands in for `adb`, with the phone of `fake-phone.mjs` behind it. */
import { rmSync } from 'node:fs';

import { openPage, playLog, sayAgain } from '../fake-log.mjs';

import { fill, inShort, inSight, middleOfRow, perform, save, standing } from './fake-forms.mjs';
import { onTheLine, outside } from './fake-outside.mjs';
import { closed, fault, keep, phone, say, spoken, told } from './fake-phone.mjs';

/** A record or an answer is written so long after the tap, and what was typed after a pause. */
const WRITTEN_MS = 230;
const TYPING_MS = 1000;
const [verb, ...rest] = process.argv.slice(2);

/** Everything that the self-check screen reads. A line that begins with `~` is lost on its way. */
function tellAll(mark = '') {
  say(`timing add_household ${phone.added} 412`);
  say(`timing step ${phone.added * 4} 95`);
  say(`timing save ${phone.added} 63`);
  const { records, half, drafts, declined, flags } = phone;
  const steps = drafts.map(({ page }) => page).join(',') || 'none';
  say(`${mark}store ${records} ${records - half} ${steps}`);
  drafts.forEach((draft, at) => {
    say(`check records-draft-${at + 1} ${draft.id} ${inShort(draft)}`);
  });
  const villages = Object.entries(declined).map((one) => one.join(' '));
  say(`check records-declined ${villages.join(', ') || 'none'}`);
  say(`check records-newest-flags ${flags}`);
}

/** Resume, from an app that was ended. */
function reopen() {
  const [draft] = phone.drafts;
  phone.screen = draft === undefined ? 'home' : 'form';
  say(`stands ${draft === undefined ? 'nowhere - - - -' : standing(draft)}`);
  if (fault === 'its question is out of sight') phone.screen = 'home';
}

function open(address) {
  // The page that is open already is not opened again.
  if (fault === 'nothing shows' || address === phone.address) return;
  const [page, query] = address.split('?');
  if (fault === `${page} goes astray` && !phone.isAstray) {
    phone.isAstray = true;
    return;
  }
  phone.address = address;
  openPage(spoken, query);
  if (page === 'reopen') {
    reopen();
    return;
  }
  if (page === 'self-check') {
    phone.screen = page;
    tellAll();
    if (query?.includes('do=search')) {
      say(`check records-search-hits ${fault === 'the search is blind' ? 0 : phone.marked}`);
      tellAll();
    }
    if (query?.includes('do=measure-form')) {
      const entered = fault === 'measuring stops' ? 3 : 10;
      phone.records += entered;
      phone.added += entered;
      // The pages of the form stand there for longer than a silence.
      sayAgain(spoken);
      say(`check timings-entered ${entered} of 10`);
      tellAll(fault === 'the last word is lost' ? '~' : '');
      if (fault === 'the last word is lost') sayAgain(spoken);
    }
    return;
  }
  const given = Object.fromEntries(new URLSearchParams(query));
  const [draft, found] = fill(given);
  say(`given ${standing(draft).split(' ')[3]}`);
  if (fault === 'the form was not all there') draft.rest += 1;
  say(`form ${given.household} ${found}`);
}

function kill(words, wait) {
  phone.kills += 1;
  const writes = words.startsWith('tap') ? WRITTEN_MS : WRITTEN_MS + TYPING_MS;
  const isWritten =
    fault === 'always late' || (fault !== 'always early' && Number(wait) * 1000 > writes);
  if (isWritten) perform(words);
  closed();
  if (phone.kills !== 5) return;
  const [draft] = phone.drafts;
  if (fault === 'half record') phone.half = 1;
  if (fault === 'a kill takes an answer') draft.rest += 1;
  if (fault === 'a kill takes the form') phone.drafts.shift();
  if (fault === 'a kill leads back') draft.question = '-';
}

function screen() {
  const nodes = inSight().map(([id, , text = ''], row) => {
    const middle = middleOfRow(row);
    const bounds = `[40,${middle - 30}][360,${middle + 30}]`;
    return `<node index="0" text="${text}" resource-id="${id}" class="x" bounds="${bounds}" />`;
  });
  return `<hierarchy>${nodes.join('')}</hierarchy>`;
}

function shell(command) {
  told(command);
  const [, address] = /am start .*:\/\/(.*)'/.exec(command) ?? [];
  const [, before, words, after] =
    /sleep ([\d.]+); input (.*?)\) .*sleep ([\d.]+); am /.exec(command) ?? [];
  const [, mode] = /airplane-mode (\w+)/.exec(command) ?? [];
  const said = outside(command);
  if (said !== null) process.stdout.write(said);
  else if (address !== undefined) open(address);
  else if (command === 'pm list packages dev.mobile.maestro') {
    process.stdout.write('package:dev.mobile.maestro\npackage:dev.mobile.maestro.test\n');
  } else if (command === 'am force-stop dev.mobile.maestro') phone.helper = false;
  else if (command.startsWith('am force-stop')) closed();
  else if (after !== undefined) kill(words, after - before);
  else if (command.includes('monkey -f')) {
    // With one tap, or with one that misses the button, the form stays as it was.
    if (command.split('Tap(200,240)').length === 3) save();
    if (fault === 'two records') phone.records += 1;
    if (fault === 'reference gone') phone.screen = 'home';
    const took = 1000 + (fault === 'slow taps' ? 500 : 84);
    process.stdout.write(
      `Events injected: 6\n## Network stats: elapsed time=${took}ms (0ms mobile`,
    );
    process.stdout.write(`, 0ms wifi, ${took}ms not connected)\n`);
  } else if (command.startsWith('input ')) {
    if (fault !== 'nothing is written in peace') perform(command.replace('input ', ''));
  } else if (command.startsWith('cat /proc')) process.stdout.write(`start-${phone.start}\n`);
  else if (command === 'getprop ro.build.version.sdk') process.stdout.write('37\n');
  else if (command.startsWith('getprop')) process.stdout.write('1\n');
  else if (command.includes('user-state')) process.stdout.write('RUNNING_UNLOCKED\n');
  else if (command.includes('uiautomator')) process.stdout.write(phone.helper ? '' : screen());
  else if (mode !== undefined) phone.offline = mode === 'enable';
}

if (verb === 'logcat') {
  if (rest[0] === '-c') rmSync(spoken, { force: true });
  else playLog(spoken);
} else {
  if (verb === 'shell') shell(rest.join(' '));
  else if (verb === 'emu') {
    told(`emu ${rest.join(' ')}`);
    onTheLine(rest);
  } else if (verb === 'reboot') {
    told('reboot');
    phone.start += 1;
    closed();
    if (fault === 'lost at the restart') phone.records -= 1;
  } else process.stdout.write('a picture');
  keep();
}
