#!/usr/bin/env node
/** Stands in for `adb`, with the phone of `fake-phone.mjs` behind it. */
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import path from 'node:path';

import { playLog } from '../fake-log.mjs';

import { outside } from './fake-outside.mjs';
import { open } from './fake-pages.mjs';
import {
  change,
  endConnection,
  fault,
  isClosed,
  killed,
  phone,
  send,
  spoken,
  told,
} from './fake-phone.mjs';

const [verb, ...rest] = process.argv.slice(2);

/**
 * The tap, and so many seconds later the end of the app. It does not take them: whatever this
 * machine is busy with, the same second always finds the app in the same place.
 */
async function tapAndKill(seconds) {
  const receipts = Math.ceil((seconds - 1.6) * 20);
  const at = seconds < 1 || fault === 'dies early' ? 'there' : seconds < 1.6 ? 'asked' : receipts;
  const end = () => {
    killed();
    process.exit();
  };
  if (seconds > 0.1) await send((where) => where === at && end());
  end();
}

/** Home, as far as the flows look at it, or the page in the place of all others. */
function screen() {
  const { offline, says } = phone();
  const about = `enabled="${!offline}" bounds="[40,500][280,560]"`;
  const button = `<node text="" resource-id="sync-now" class="x" ${about} />`;
  return `<hierarchy><node text="${says}" class="x" />${isClosed() ? '' : button}</hierarchy>`;
}

async function shell(command) {
  told(command);
  const [, page] = /am start .*:\/\/(.*)'/.exec(command) ?? [];
  const [, before, after] = /sleep ([\d.]+); input tap .*sleep ([\d.]+); am /.exec(command) ?? [];
  const print = (line) => process.stdout.write(`${line}\n`);
  const said = await outside(command);
  if (said !== null) process.stdout.write(said);
  else if (page !== undefined) await open(page);
  else if (after !== undefined) await tapAndKill(after - before);
  else if (command.startsWith('input tap')) {
    spawn(process.execPath, [path.join(import.meta.dirname, 'fake-app.mjs')], {
      detached: true,
      stdio: 'ignore',
    }).unref();
  } else if (command.startsWith('cat /proc')) print(`start-${phone().starts}`);
  else if (command.includes('user-state')) print('RUNNING_UNLOCKED');
  else if (command === 'getprop ro.build.version.sdk') print('37');
  else if (command.startsWith('getprop')) print('1');
  else if (command.includes('airplane-mode')) {
    change(() => ({ offline: command.endsWith('enable') }));
  } else if (command === 'pm list packages dev.mobile.maestro') {
    print('package:dev.mobile.maestro\npackage:dev.mobile.maestro.test');
  } else if (command === 'am force-stop dev.mobile.maestro') change(() => ({ helper: false }));
  else if (/^am force-stop [^ ]*app$/.test(command)) endConnection();
  // Nobody can read the screen while Maestro's helper runs.
  else if (command.includes('uiautomator') && !phone().helper) print(screen());
}

if (phone().isAway && verb !== 'wait-for-device') {
  process.stderr.write('adb: device offline\n');
  process.exit(1);
}
if (verb === 'logcat') {
  if (rest[0] === '-c') rmSync(spoken, { force: true });
  else playLog(spoken);
} else if (verb === 'shell') await shell(rest.join(' '));
else if (verb === 'reboot') {
  told('reboot');
  endConnection();
  change(({ starts, saved }) => ({
    starts: starts + 1,
    page: null,
    road: null,
    saved: fault === 'loses one at the restart' ? saved.slice(1) : saved,
  }));
} else if (verb === 'wait-for-device') change(() => ({ isAway: false }));
else if (verb === 'reverse') {
  told(`reverse ${rest[0]}`);
  change(() => ({ road: Number(rest[1].replace('tcp:', '')) }));
} else if (verb.endsWith('install')) told([verb, path.basename(rest[0])].join(' '));
else process.stdout.write('a picture');
