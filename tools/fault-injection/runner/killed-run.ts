/**
 * One run of the sender in a process of its own: the half of kills.test.ts that is killed.
 *
 *   killed-run.ts <the phone's folder> <its key store as JSON> [<number of a statement>]
 *
 * It says each part of the run as it begins. With a number it kills itself just before that
 * statement on its storage, counted from 0 at the reply.
 */
import assert from 'node:assert/strict';
import { writeSync } from 'node:fs';

import { PhoneFolder } from '@/storage/node/phone';

import { TestPhone } from './phone';

const [, , folder = '', keys = '{}', last] = process.argv;
const STANDARD_OUTPUT = 1;
const say = (line: string) => writeSync(STANDARD_OUTPUT, `${line}\n`);

const phone = new TestPhone(new PhoneFolder(folder));
// The households alone, so that each part of the run is one request. What an end of the app does to
// a check-in is asked at every one of its steps in Jest, and by the walks.
phone.checkIn = () => Promise.resolve();
for (const [name, value] of Object.entries(JSON.parse(keys) as Record<string, string>)) {
  phone.folder.keys.set(name, value);
}
await phone.start();

let statements = 0;
function beforeStatement(): void {
  if (String(statements) === last) process.kill(process.pid, 'SIGKILL');
  statements += 1;
}
phone.passed = (what) => {
  say(what);
  if (what === 'answered') phone.folder.fault = beforeStatement;
};
say('opened');
const run = await phone.sync();
assert.equal(run.ending, 'all_sent', JSON.stringify(run));
say(`done ${statements}`);
