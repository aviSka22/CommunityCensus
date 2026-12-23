/**
 * The phone that `fake-adb.mjs` and `fake-maestro.mjs` play in `form.test.ts`: what it holds is in
 * the file FAKE_PHONE, what it was told in `.told`, and its log in `.spoken`. It does all that the
 * flows expect, apart from what FAKE_FAULT says.
 */
import { appendFileSync, existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';

const file = process.env.FAKE_PHONE;
export const spoken = `${file}.spoken`;
export const fault = process.env.FAKE_FAULT ?? '';

export const phone = existsSync(file)
  ? JSON.parse(readFileSync(file, 'utf8'))
  : {
      records: Number(/^holds (\d+)$/.exec(fault)?.[1] ?? 0),
      half: 0,
      form: null,
      /** The checks that were passed in the newest household. */
      flags: 'none',
      screen: 'home',
      /** Of the page that the app was last asked to open, while it runs. */
      address: null,
      /** One address has gone astray. */
      isAstray: false,
      /** Maestro's helper runs, and nobody else can read the screen. */
      helper: false,
      offline: false,
      start: 1,
      added: 0,
      kills: 0,
    };
/** In one move: the log is played by a process of its own, which must not find half of it. */
export const keep = () => {
  const whole = `${file}.${process.pid}`;
  writeFileSync(whole, JSON.stringify(phone));
  renameSync(whole, file);
};
export const told = (line) => appendFileSync(`${file}.told`, `${line}\n`);
export const say = (line) => appendFileSync(spoken, `${line}\n`);

/** Save has written the record of the form that stood at Review. */
export function save() {
  phone.records += 1;
  phone.form = null;
  phone.screen = 'saved';
}
