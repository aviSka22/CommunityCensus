#!/usr/bin/env node
/**
 * Stands in for `adb` in `screens.test.ts`: a phone whose app draws every page without a fault,
 * apart from what FAKE_FAULT says. It keeps what it was told in the file FAKE_LOG.
 */
import { appendFileSync, readFileSync } from 'node:fs';

import { playLog } from '../fake-log.mjs';

const log = process.env.FAKE_LOG;
const spoken = `${log}.spoken`;
const [verb, ...rest] = process.argv.slice(2);
const fault = process.env.FAKE_FAULT ?? '';

/** What this phone counts on the pages with a planted fault. */
const PLANTED = { 'planted.': '1 1 1 0 0', 'long-word': '0 0 1 0 0' };

const pageOf = (command) => {
  const address = new URL(/'(\S+)'/.exec(command)[1]);
  const part = (name) => address.searchParams.get(name);
  const scales = readFileSync(log, 'utf8').match(/font_scale (\d)/g);
  return [
    ...['screen', 'state', 'fixture', 'language', 'theme', 'textSize'].map(part),
    `${Number(scales.at(-1).at(-1)) * 100}`,
  ].join('.');
};

if (verb === 'shell') {
  const command = rest.join(' ');
  appendFileSync(log, `${command}\n`);
  if (command.startsWith('am start')) {
    const page = pageOf(command);
    const [, planted = '0 0 0 0 0'] =
      Object.entries(PLANTED).find(([name]) => fault !== 'blind' && page.includes(name)) ?? [];
    const [wrong, instead] = fault.split('=');
    if (fault !== 'dead' && page !== wrong) {
      appendFileSync(spoken, `probe ${page} ${planted}\n`);
    } else if (instead !== undefined) {
      const [clipped, , broken] = instead.split(' ');
      const cut = clipped === '0' ? '' : `cut ${page} needs 9.0x9.0 wide\n`;
      const words = broken === '0' ? '' : `broken ${page} 16 10,6\n`;
      appendFileSync(spoken, `${cut}${words}probe ${page} ${instead}\n`);
    } else if (fault !== 'dead') {
      appendFileSync(spoken, `opened ${page}\nrestless ${page} 300 0 0 0\n`);
    }
  }
} else if (verb === 'exec-out') {
  process.stdout.write('a picture');
} else if (verb === 'logcat' && rest[0] !== '-c') {
  playLog(spoken);
}
