/** The iPhone simulator that the flows of the sending run on, and the app on it. */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

import type { Speaking } from '../adb.ts';

import type { Phone } from './phone.ts';

const XCRUN = process.env['XCRUN'] ?? 'xcrun';
/** Where React Native puts what an app says on its console, also in a build for the stores. */
const FROM_THE_APP = "subsystem == 'com.facebook.react.log' AND category == 'javascript'";
/** `2026-12-24 05:17:27.034 I  CommunityCensusTest[76499:325aa] [com.facebook...:javascript] ` */
const BEFORE_ITS_WORDS = /^.*?\[(\d+):[0-9a-f]+\] \[com\.facebook\.react\.log:javascript\] /;
/** What macOS writes down of a program that ended through an error of its own. */
const REPORTS = path.join(homedir(), 'Library/Logs/DiagnosticReports');

const notHere = (): never => {
  throw new Error('the iPhone simulator has no such thing');
};

/** The simulator of this name. It shares this machine's own "localhost". */
export function iPhone(device: string, authority: string): Phone {
  const simctl = (verb: string, ...given: readonly string[]) =>
    execFileSync(XCRUN, ['simctl', verb, device, ...given], { timeout: 600_000 });
  const log = (...how: readonly string[]) =>
    ['spawn', device, 'log', ...how, '--style', 'compact', '--predicate', FROM_THE_APP] as const;
  /** `clearKeychain` empties the key store, and with it goes whom the simulator was told to trust. */
  const trustTheServer = () => void simctl('keychain', 'add-root-cert', authority);
  const began = Date.now();
  /** The process of the app that spoke last. */
  let speaker: number | null = null;

  const speaking: Speaking = {
    program: 'log stream',
    greets: true,
    follow: () =>
      spawn(XCRUN, ['simctl', ...log('stream', '--level', 'info')], {
        stdio: ['ignore', 'pipe', 'inherit'],
      }),
    own: () =>
      `${execFileSync(XCRUN, ['simctl', ...log('show', '--info', '--last', '3m')], {
        maxBuffer: 64 * 1024 * 1024,
        timeout: 120_000,
      })}`
        .trimEnd()
        .split('\n'),
    wordsIn(line) {
      const [before, number] = BEFORE_ITS_WORDS.exec(line) ?? [];
      // The program says a line or two of its own.
      if (before === undefined) return '';
      speaker = Number(number);
      return line.slice(before.length);
    },
    open: (address) => void simctl('openurl', address),
    hasDied: () =>
      existsSync(REPORTS) &&
      readdirSync(REPORTS).some(
        (name) =>
          name.startsWith('CommunityCensus') && statSync(path.join(REPORTS, name)).mtimeMs > began,
      ),
    said: () => speaking.own().slice(-60).join('\n'),
  };

  return {
    speaking,
    process() {
      if (speaker === null) throw new Error('the app has said nothing yet');
      return speaker;
    },
    end: (appId) => void simctl('terminate', appId),
    restart() {
      simctl('shutdown');
      simctl('boot');
      simctl('bootstatus', '-b');
      // It reached the server until it started anew, and then no more.
      trustTheServer();
      return Promise.resolve();
    },
    trustTheServer,
    network: () => undefined,
    comeBack: () => undefined,
    asRoot: notHere,
    setClock: notHere,
    clock: notHere,
    picture: (file) => void simctl('io', 'screenshot', file),
    // `tools/phone/ios-smoke` says it, for all that runs there.
    explain: () => undefined,
  };
}
