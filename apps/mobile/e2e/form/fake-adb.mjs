#!/usr/bin/env node
/** Stands in for `adb`, with the phone of `fake-phone.mjs` behind it. */
import { rmSync } from 'node:fs';

import { playLog } from '../fake-log.mjs';

import { fault, keep, phone, save, say, spoken, told } from './fake-phone.mjs';

/** The record is written so long after the tap. */
const WRITTEN_MS = 230;
const [verb, ...rest] = process.argv.slice(2);

function open(page, household) {
  if (fault === 'nothing shows') return;
  phone.screen = page;
  if (page === 'self-check') {
    say(`timing add_household ${phone.added} 412`);
    say(`timing step ${phone.added * 4} 95`);
    say(`timing save ${phone.added} 63`);
    say(
      `store ${phone.records} ${phone.records - phone.half} ${phone.form === null ? 'none' : 'review'}`,
    );
    return;
  }
  const isKept = phone.form === household && fault !== 'answer lost';
  say(`form ${household} ${isKept ? 'kept' : phone.form === null ? 'filled' : 'other'}`);
  phone.form = household;
}

function kill(wait) {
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
  const [, page, household] = /am start .*:\/\/([\w-]+)(?:\?household=(\d+))?'/.exec(command) ?? [];
  const [, before, after] = /sleep ([\d.]+); input tap .*sleep ([\d.]+); am /.exec(command) ?? [];
  const [, mode] = /airplane-mode (\w+)/.exec(command) ?? [];
  if (page !== undefined) open(page, household);
  else if (after !== undefined) kill(after - before);
  else if (command.startsWith('date')) {
    save();
    if (fault === 'two records') phone.records += 1;
    if (fault === 'reference gone') phone.screen = 'home';
    const slow = fault === 'slow taps' ? 500 : 84;
    process.stdout.write(`1790000000000000000\n${1790000000000 + slow}000000\n`);
  } else if (command.startsWith('input tap')) save();
  else if (command.startsWith('cat /proc')) process.stdout.write(`start-${phone.start}\n`);
  else if (command.startsWith('getprop')) process.stdout.write('1\n');
  else if (command.includes('user-state')) process.stdout.write('RUNNING_UNLOCKED\n');
  else if (command.includes('uiautomator')) process.stdout.write(screen());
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
    if (fault === 'lost at the restart') phone.records -= 1;
  } else process.stdout.write('a picture');
  keep();
}
