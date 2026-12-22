#!/usr/bin/env node
/**
 * Stands in for `adb` in `screens.test.ts`: a phone whose app draws every page without a fault,
 * apart from what FAKE_FAULT says. It keeps what it was told in the file FAKE_LOG.
 */
import { appendFileSync, existsSync, readFileSync, watchFile } from 'node:fs';

const log = process.env.FAKE_LOG;
const spoken = `${log}.spoken`;
const [verb, ...rest] = process.argv.slice(2);
const fault = process.env.FAKE_FAULT ?? '';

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
    const counts = page.startsWith('planted') && fault !== 'blind' ? '1 1 1 0 0' : '0 0 0 0 0';
    const [broken, instead] = fault.split('=');
    if (fault !== 'dead' && page !== broken) {
      appendFileSync(spoken, `probe ${page} ${counts}\n`);
    } else if (instead !== undefined) {
      appendFileSync(spoken, `probe ${page} ${instead}\n`);
    }
  }
} else if (verb === 'exec-out') {
  process.stdout.write('a picture');
} else if (verb === 'logcat' && rest[0] !== '-c') {
  let read = 0;
  const speak = () => {
    if (!existsSync(spoken)) return;
    const all = readFileSync(spoken, 'utf8');
    process.stdout.write(all.slice(read));
    read = all.length;
  };
  watchFile(spoken, { interval: 5 }, speak);
  setInterval(speak, 5);
}
