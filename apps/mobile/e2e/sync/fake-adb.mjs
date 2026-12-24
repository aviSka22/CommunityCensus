#!/usr/bin/env node
/** Stands in for `adb`, with the phone of `fake-phone.mjs` behind it. */
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import path from 'node:path';

import { openPage, playLog } from '../fake-log.mjs';

import { outside } from './fake-outside.mjs';
import {
  change,
  enter,
  fault,
  isClosed,
  mark,
  phone,
  say,
  send,
  spoken,
  told,
} from './fake-phone.mjs';

const [verb, ...rest] = process.argv.slice(2);

function selfCheck() {
  const { saved, received, held, spoilt } = phone();
  const all = saved.length + received.length + held.length;
  const values = {
    all,
    saved: saved.length,
    received: received.length,
    held: held.length,
    secured: 0,
    trimmed: 0,
    verified: `${all - spoilt} of ${all}`,
    drafts: 'none',
  };
  say(`store ${all} ${all - spoilt} none`);
  for (const [id, value] of Object.entries(values)) say(`check records-${id} ${value}`);
}

async function open(page) {
  if (fault === 'nothing shows') return;
  if (fault === 'an address goes astray' && !phone().isAstray && page.startsWith('self-check')) {
    change(() => ({ isAstray: true }));
    return;
  }
  // Whatever opens the app also asks it to send.
  await send();
  // The page that is open already is not opened again.
  const isOpen = phone().page === page;
  change(() => ({ page }));
  if (isOpen || isClosed() || !page.startsWith('self-check')) return;
  openPage(spoken, page.split('?')[1]);
  selfCheck();
  const [, button] = /do=([\w-]+)/.exec(page) ?? [];
  if (button === undefined) return;
  if (button === 'enter-households') {
    enter();
    say('check records-entered 20 of 20');
  } else if (button === 'send') say(`check sending-ending ${await send()}`);
  else say(`check records-structure ${mark(button.replace('structure-', ''))}`);
  selfCheck();
}

/**
 * The tap, and so many seconds later the end of the app. It does not take them: whatever this
 * machine is busy with, the same second always finds the app in the same place.
 */
async function tapAndKill(seconds) {
  const receipts = Math.ceil((seconds - 1.6) * 20);
  const at = seconds < 1 || fault === 'dies early' ? 'there' : seconds < 1.6 ? 'asked' : receipts;
  const end = () => {
    change(({ kills, saved }) => ({
      kills: kills + 1,
      page: null,
      saved: fault === 'loses one at a kill' && kills === 2 ? saved.slice(1) : saved,
      spoilt: fault === 'a byte changes' && kills === 2 ? 1 : 0,
    }));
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
  // Nobody can read the screen while Maestro's helper runs.
  else if (command.includes('uiautomator') && !phone().helper) print(screen());
}

if (verb === 'logcat') {
  if (rest[0] === '-c') rmSync(spoken, { force: true });
  else playLog(spoken);
} else if (verb === 'shell') await shell(rest.join(' '));
else if (verb === 'reboot') {
  told('reboot');
  change(({ starts, saved }) => ({
    starts: starts + 1,
    page: null,
    road: null,
    isRoot: false,
    saved: fault === 'loses one at the restart' ? saved.slice(1) : saved,
  }));
} else if (verb === 'root' || verb === 'unroot') {
  told(verb);
  // What goes on over adb ends with it: also the road.
  change(() => ({ isRoot: verb === 'root' && fault !== 'nobody may be root', road: null }));
} else if (verb === 'wait-for-device') told(verb);
else if (verb === 'reverse') {
  told(`reverse ${rest[0]}`);
  change(() => ({ road: Number(rest[1].replace('tcp:', '')) }));
} else if (verb.endsWith('install')) told([verb, path.basename(rest[0])].join(' '));
else process.stdout.write('a picture');
