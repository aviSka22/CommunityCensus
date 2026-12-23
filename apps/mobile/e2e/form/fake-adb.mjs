#!/usr/bin/env node
/** Stands in for `adb`, with the phone of `fake-phone.mjs` behind it. */
import { rmSync } from 'node:fs';

import { openPage, playLog, sayAgain } from '../fake-log.mjs';

import { fault, keep, phone, save, say, spoken, told } from './fake-phone.mjs';

/** The record is written so long after the tap. */
const WRITTEN_MS = 230;
const [verb, ...rest] = process.argv.slice(2);

/** Everything that the self-check screen reads. A line that begins with `~` is lost on its way. */
function tellAll(mark = '') {
  say(`timing add_household ${phone.added} 412`);
  say(`timing step ${phone.added * 4} 95`);
  say(`timing save ${phone.added} 63`);
  say(
    `${mark}store ${phone.records} ${phone.records - phone.half} ${phone.form === null ? 'none' : 'review'}`,
  );
  say(`check records-newest-flags ${phone.flags}`);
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
  const household = new URLSearchParams(query).get('household');
  phone.screen = page;
  if (page === 'self-check') {
    tellAll();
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
  const isKept = phone.form === household && fault !== 'answer lost';
  say(`form ${household} ${isKept ? 'kept' : phone.form === null ? 'filled' : 'other'}`);
  phone.form = household;
}

/** The app takes its times anew from each start. */
function closed() {
  phone.address = null;
  phone.added = 0;
}

function kill(wait) {
  closed();
  phone.kills += 1;
  const isWritten =
    fault === 'always late' || (fault !== 'always early' && Number(wait) * 1000 > WRITTEN_MS);
  if (isWritten) save();
  if (fault === 'half record' && phone.kills === 5) phone.half = 1;
}

function screen() {
  const [id, place] = phone.screen === 'saved' ? ['reference', 90] : ['save', 210];
  const isThere = phone.screen === 'saved' || phone.screen === 'fill';
  const node = `<node index="0" text="" resource-id="${id}" class="x" bounds="[40,${place}][360,${place + 60}]" />`;
  return `<hierarchy>${isThere ? node : ''}</hierarchy>`;
}

function shell(command) {
  told(command);
  const [, address] = /am start .*:\/\/(.*)'/.exec(command) ?? [];
  const [, before, after] = /sleep ([\d.]+); input tap .*sleep ([\d.]+); am /.exec(command) ?? [];
  const [, mode] = /airplane-mode (\w+)/.exec(command) ?? [];
  if (address !== undefined) open(address);
  else if (command === 'pm list packages dev.mobile.maestro') {
    process.stdout.write('package:dev.mobile.maestro\npackage:dev.mobile.maestro.test\n');
  } else if (command === 'am force-stop dev.mobile.maestro') phone.helper = false;
  else if (command.startsWith('am force-stop')) closed();
  else if (after !== undefined) kill(after - before);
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
  } else if (command.startsWith('input tap')) save();
  else if (command.startsWith('cat /proc')) process.stdout.write(`start-${phone.start}\n`);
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
  else if (verb === 'reboot') {
    told('reboot');
    phone.start += 1;
    closed();
    if (fault === 'lost at the restart') phone.records -= 1;
  } else process.stdout.write('a picture');
  keep();
}
