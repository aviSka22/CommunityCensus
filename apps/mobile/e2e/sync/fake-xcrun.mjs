#!/usr/bin/env node
/** Stands in for `xcrun simctl`, with the phone of `fake-phone.mjs` as the simulator. */
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

import { change, endApp, fault, links, running, spoken, told } from './fake-phone.mjs';

const [, verb, ...rest] = process.argv.slice(2);
told(['simctl', verb, ...rest].join(' '));

const textOf = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : '');
/** One that was ended may still stand in the list of processes, as a "Z". */
function isRunning() {
  if (!existsSync(running)) return false;
  const { stdout } = spawnSync('ps', ['-o', 'stat=', '-p', textOf(running)], { encoding: 'utf8' });
  return /^[^Z]/.test(stdout.trim());
}

/** The app opens it, and it starts for that where it is not running. Nobody waits for it. */
function openLink(address) {
  if (fault === 'no address opens') return;
  if (fault === 'the app crashes') {
    const reports = path.join(homedir(), 'Library/Logs/DiagnosticReports');
    mkdirSync(reports, { recursive: true });
    writeFileSync(path.join(reports, 'CommunityCensusTest-2026-12-24-100000.ips'), '{}');
    return;
  }
  const number = textOf(links).split('\n').length - 1;
  appendFileSync(links, `${address.replace(/^.*:\/\//, '')}\n`);
  if (isRunning()) return;
  const app = path.join(import.meta.dirname, 'fake-iphone-app.mjs');
  spawn(process.execPath, [app, `${number}`], { detached: true, stdio: 'ignore' }).unref();
}

/** The log of the system as macOS writes it. `stream` gives what comes, and `show` what was. */
function playLog(how) {
  const print = (lines) => {
    const before = `2026-12-24 10:00:00.000 I  CommunityCensusTest[${textOf(running)}:1a2b]`;
    for (const line of lines.trimEnd().split('\n').filter(Boolean)) {
      process.stdout.write(`${before} [com.facebook.react.log:javascript] ${line}\n`);
    }
  };
  process.stdout.write('Timestamp               Ty Process[PID:TID]\n');
  if (how === 'show') {
    print(textOf(spoken));
    return;
  }
  let read = textOf(spoken).length;
  setInterval(() => {
    const all = textOf(spoken);
    print(all.slice(read));
    read = all.length;
  }, 5);
}

if (verb === 'openurl') openLink(rest[1]);
if (verb === 'spawn') playLog(rest[2]);
if (verb === 'terminate' || verb === 'shutdown') endApp();
// Whom it trusts it reads when it starts.
if (verb === 'boot') change(({ isCleared }) => ({ trusts: !isCleared }));
if (rest.includes('add-root-cert')) change(() => ({ trusts: true }));
if (verb === 'io') writeFileSync(rest.at(-1), 'a picture');
