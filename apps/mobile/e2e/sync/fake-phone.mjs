/**
 * The phone of `sync.test.ts`, which `fake-adb.mjs`, `fake-xcrun.mjs` and `fake-maestro.mjs` play:
 * what it holds is in the file FAKE_PHONE, what it was told in `.told`, and its log in `.spoken`.
 * Its app sends through a real connection, and does all that the flows expect, apart from what
 * FAKE_FAULT says.
 */
import { appendFileSync, existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { createInterface } from 'node:readline';
import { setTimeout as pause } from 'node:timers/promises';

const file = process.env.FAKE_PHONE;
export const spoken = `${file}.spoken`;
export const fault = process.env.FAKE_FAULT ?? '';
export const told = (line) => appendFileSync(`${file}.told`, `${line}\n`);
export const say = (line) => appendFileSync(spoken, `${line}\n`);

export const BATCH = 20;
const RECEIPT_MS = 2;
const FRESH = { member: null, asked: null, made: 0, saved: [], received: [], spoilt: 0 };
const NEW = { ...FRESH, offline: false, starts: 1, kills: 0, road: null, page: null, trusts: true };

export const phone = () => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : NEW);
/** In one move, because the app and the commands are processes of their own. */
export function change(how) {
  const now = phone();
  Object.assign(now, how(now));
  const whole = `${file}.${process.pid}`;
  writeFileSync(whole, JSON.stringify(now));
  renameSync(whole, file);
}

/** With its key store cleared, in which an iPhone also has the authorities that it was given. */
export const install = () => change(() => ({ ...FRESH, isCleared: true }));
export const enter = (many = BATCH) =>
  change(({ made, saved, starts, member }) => ({
    made: made + many,
    saved: [
      ...saved,
      ...Array.from({ length: many }, (_, at) => `${member}-${starts}-${made + at}`),
    ],
  }));

/**
 * The app sends the oldest first and one batch at a time, for as long as answers come. `reached`
 * hears how far it is: at the server, with a request on its way, and after each receipt.
 */
export async function send(reached = () => undefined) {
  // `adb reverse` goes on in aeroplane mode, so that is no reason not to.
  const road = phone().road ?? Number(process.env.FAKE_IPHONE ?? 0);
  if (phone().saved.length === 0 || road === 0 || fault === 'the button is dead') return;
  const socket = connect(road, '127.0.0.1').on('error', () => undefined);
  const answers = createInterface({ input: socket })[Symbol.asyncIterator]();
  /** Null where the connection was lost. */
  const ask = async (what) => {
    await new Promise((gone) => socket.write(`${JSON.stringify(what)}\n`, gone));
    if (Array.isArray(what)) reached('asked');
    const { value } = await answers.next().catch(() => ({}));
    return value === undefined ? null : JSON.parse(value);
  };
  let isThere = (await ask('hello')) !== null;
  isThere &&= phone().trusts;
  if (isThere) reached('there');
  let receipts = 0;
  while (isThere && phone().saved.length > 0) {
    const batch = phone().saved.slice(0, BATCH);
    const keep = (id) =>
      change(({ saved, received }) => ({
        saved: saved.filter((one) => one !== id),
        received: [...received, id],
      }));
    if (fault === 'believes without an answer') batch.forEach(keep);
    const answer = await ask(batch);
    isThere = answer !== null && fault !== 'leaves some behind';
    for (const id of answer ?? []) {
      await pause(RECEIPT_MS);
      if (phone().saved.includes(id)) keep(id);
      reached((receipts += 1));
    }
  }
  socket.destroy();
}
