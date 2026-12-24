/**
 * The phone that `fake-adb.mjs` and `fake-maestro.mjs` play in `form.test.ts`: what it holds is in
 * the file FAKE_PHONE, what it was told in `.told`, and its log in `.spoken`. It does all that the
 * flows expect, apart from what FAKE_FAULT says. Its forms are in `fake-forms.mjs`.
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
      /** The unfinished forms, the newest first, and how many were ever begun. */
      drafts: [],
      begun: 0,
      /** How many did not agree, by their village. */
      declined: {},
      /** The name of the head and the number of each household that was saved. */
      families: [],
      /** Values of the database in which the words stand that the self-check screen looks for. */
      marked: 0,
      /** The checks that were passed in the newest household. */
      flags: 'none',
      screen: 'home',
      /** What lies over the page of a form: a list, or the answers of one question. */
      layer: 0,
      /** Of the page that the app was last asked to open, while it runs. */
      address: null,
      /** One address has gone astray. */
      isAstray: false,
      /** What the page says that could not be done, by the key of its text. */
      trouble: null,
      /** 0 for none, 1 while it rings, 2 when it was answered. */
      call: 0,
      hasFoundNetwork: false,
      isOutOfSight: false,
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

/** The app is ended. It takes its times anew from each start. */
export function closed() {
  phone.screen = 'home';
  phone.layer = 0;
  phone.trouble = null;
  phone.address = null;
  phone.added = 0;
}
