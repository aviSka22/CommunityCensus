#!/usr/bin/env node
/**
 * Stands in for `adb` in `screens.test.ts`: a phone whose app draws every page without a fault,
 * apart from what FAKE_FAULT says. Without a fault some pages are longer than its display. It keeps
 * what it was told in the file FAKE_LOG.
 */
import { appendFileSync, readFileSync } from 'node:fs';

import { playLog } from '../fake-log.mjs';

import { drawLonger, moveLonger, openLonger } from './fake-pages.mjs';

const log = process.env.FAKE_LOG;
const spoken = `${log}.spoken`;
const longer = `${log}.longer`;
const [verb, ...rest] = process.argv.slice(2);
const fault = process.env.FAKE_FAULT ?? '';

/** What this phone counts on the pages with a planted fault. */
const PLANTED = { 'planted.': '1 1 1 0 0', 'long-word': '0 0 1 0 0' };

const partsOf = (command) => {
  const address = new URL(/'(\S+)'/.exec(command)[1]);
  const part = (name) => address.searchParams.get(name);
  const all = readFileSync(log, 'utf8');
  const scales = all.match(/font_scale (\d)/g);
  const page = [
    ...['screen', 'state', 'fixture', 'language', 'theme', 'textSize'].map(part),
    `${Number(scales.at(-1).at(-1)) * 100}`,
  ].join('.');
  return { page, opened: `opened ${part('n')}`, isFirst: all.split(command).length === 2 };
};

if (verb === 'shell') {
  const command = rest.join(' ');
  appendFileSync(log, `${command}\n`);
  if (command.startsWith('am start')) {
    const { page, opened, isFirst } = partsOf(command);
    const [, counts = '0 0 0 0 0'] =
      Object.entries(PLANTED).find(([name]) => fault !== 'blind' && page.includes(name)) ?? [];
    const [wrong, instead] = fault.split('=');
    const well = `probe ${page} ${counts}\n`;
    /** What is heard of a page whose address, or a line of it, is lost on the way. */
    const heard = {
      'every address lost': '',
      'an address lost': isFirst ? '' : `${opened}\n${well}`,
      'the counts lost': `${opened}\nagain ${opened}\nagain ${well}`,
      'every line lost': `~${opened}\n~${well}`,
      'a slow answer': `${opened}\nagain ${opened}\n${well}`,
      'a crash': isFirst ? 'Process: org.example.app, PID: 42\n' : `${opened}\n${well}`,
      'a signal': isFirst ? 'Process org.example.app (pid 42) has died\n' : `${opened}\n${well}`,
    }[instead];
    const below = fault === '' ? openLonger(longer, page) : 0;
    if (fault !== 'dead' && page !== wrong) {
      const goesOn = below === 0 ? '' : `below ${page} ${below}\n`;
      appendFileSync(spoken, `${opened}\n${goesOn}${well}`);
    } else if (heard !== undefined) {
      appendFileSync(spoken, heard);
    } else if (instead !== undefined) {
      const [clipped, , broken] = instead.split(' ');
      const cut = clipped === '0' ? '' : `cut ${page} needs 9.0x9.0 wide\n`;
      const words = broken === '0' ? '' : `broken ${page} 16 10,6\n`;
      appendFileSync(spoken, `${opened}\n${cut}${words}probe ${page} ${instead}\n`);
    } else if (fault !== 'dead') {
      appendFileSync(spoken, `${opened}\nrestless ${page} 300 0 0 0\n`);
    }
  }
  if (command.startsWith('input motionevent')) moveLonger(longer, command);
  if (command.includes('uiautomator dump')) {
    process.stdout.write(
      '<node resource-id="fill" text="a name"/><node resource-id="probe-page"/>',
    );
  }
} else if (verb === 'exec-out') {
  process.stdout.write(drawLonger(longer) ?? 'a picture');
} else if (verb === 'logcat' && rest[0] !== '-c' && fault !== 'the log ends') {
  playLog(spoken);
}
