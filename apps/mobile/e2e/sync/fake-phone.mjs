/**
 * The phone of `sync.test.ts`, which `fake-adb.mjs`, `fake-xcrun.mjs` and `fake-maestro.mjs` play:
 * what it holds is in the file FAKE_PHONE, what it was told in `.told`, and its log in `.spoken`.
 * An iPhone has the number of its running app in `.app`, and in `.links` what the app is to open.
 * Its app sends through a real connection, and does all that the flows expect, apart from what
 * FAKE_FAULT says.
 */
import {
  appendFileSync,
  existsSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { spawn } from 'node:child_process';
import { connect } from 'node:net';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as pause } from 'node:timers/promises';

const file = process.env.FAKE_PHONE;
export const spoken = `${file}.spoken`;
export const links = `${file}.links`;
export const running = `${file}.app`;
export const fault = process.env.FAKE_FAULT ?? '';
export const told = (line) => appendFileSync(`${file}.told`, `${line}\n`);
export const say = (line) => appendFileSync(spoken, `${line}\n`);

export const BATCH = 20;
const RECEIPT_MS = Number(process.env.FAKE_RECEIPT_MS ?? 2);
/** The structure of a file that this app makes, and knows. */
const OWN = 6;
/**
 * What stands in the file of a new member. `secured` has when each may go, `heard` the last time of
 * the server, and `writes` counts what else was written there.
 */
export const NOTHING = {
  ...{ saved: [], received: [], held: [], secured: {}, trimmed: [], heard: 0, spoilt: 0 },
  ...{ structure: OWN, isTakenBack: false, writes: 0 },
};
/** `others`: the files of the members who were here before. */
const FRESH = { ...NOTHING, member: null, asked: null, made: 0, others: {}, says: '' };
/** `clock`: so many milliseconds off the right time. */
const PHONE = { offline: false, starts: 1, kills: 0, road: null, page: null, trusts: true };
const NEW = { ...FRESH, ...PHONE, clock: 0, isFull: false };

export const phone = () => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : NEW);
/** In one move, because the app and the commands are processes of their own. */
export function change(how) {
  const now = phone();
  Object.assign(now, how(now));
  const whole = `${file}.${process.pid}`;
  writeFileSync(whole, JSON.stringify(now));
  renameSync(whole, file);
}

/** The connection that the app has open, as a place and as the number of a program. */
const open = `${file}.open`;
const opener = `${file}.opener`;
/** The app, or the phone, is gone, and with it what was open. */
export function endConnection() {
  if (!existsSync(opener)) return;
  end(opener);
  rmSync(open, { force: true });
}
function end(program) {
  try {
    process.kill(Number(readFileSync(program, 'utf8')), 'SIGKILL');
  } catch {
    // It was gone already.
  }
  rmSync(program, { force: true });
}
/** After a run that went well a connection stays open, and the next run goes on with it. */
async function leaveConnection(road) {
  if (existsSync(open)) return;
  const program = path.join(import.meta.dirname, 'fake-connection.mjs');
  const kept = spawn(process.execPath, [program, `${road}`, open], {
    detached: true,
    stdio: 'ignore',
  });
  kept.unref();
  writeFileSync(opener, `${kept.pid}`);
  while (!existsSync(open) && kept.exitCode === null) await pause(5);
}

/** The app was ended while it did something. */
export function killed() {
  endConnection();
  change(({ kills, saved }) => ({
    kills: kills + 1,
    page: null,
    saved: fault === 'loses one at a kill' && kills === 2 ? saved.slice(1) : saved,
    spoilt: fault === 'a byte changes' && kills === 2 ? 1 : 0,
  }));
}
/** The app of an iPhone, where it is running. Nothing is left of it that counts as a kill. */
export function endApp() {
  endConnection();
  if (existsSync(running)) end(running);
}

/** With its key store cleared, in which an iPhone also has the authorities that it was given. */
export function install() {
  endApp();
  change(() => ({ ...FRESH, isCleared: true }));
}
export const enter = (many = BATCH) =>
  change(({ made, saved, starts, member, writes }) => ({
    made: made + many,
    writes: writes + 1,
    saved: [
      ...saved,
      ...Array.from({ length: many }, (_, at) => `${member}-${starts}-${made + at}`),
    ],
  }));

/** Whoever signs in has their own file, and the one of the member before is put away. */
export const signIn = (member) =>
  change(({ member: before, others, ...now }) => {
    if (member === before) return {};
    const own = Object.fromEntries(Object.keys(NOTHING).map((name) => [name, now[name]]));
    const { [member]: theirs = NOTHING, ...rest } = others;
    return { ...theirs, member, others: before === null ? rest : { ...rest, [before]: own } };
  });

/** The certificate of the server counts from two days ago to sixty days on. */
const DAY = 24 * 60 * 60 * 1000;
function isDateWrong() {
  const { clock } = phone();
  return fault !== 'any date will do' && (clock < -2 * DAY || clock > 60 * DAY);
}

/** Of the texts of the app those that a flow looks for. */
const CHECK_DATE = 'Check the date on this phone';
const NEWER = 'This app is older than the records on this phone.';

/** A newer app has made the file. Nothing of this one shows but the page that says so. */
export const isClosed = () => phone().structure > OWN;
/** For the next start: the file is said to be one of a newer app, one step behind, or its own. */
export function mark(as) {
  const { structure } = phone();
  const now = OWN + { newer: 1, older: -1, own: 0, before: -1 }[as];
  change(() => ({ structure: now, isTakenBack: as === 'before' }));
  return `${structure} to ${now}`;
}
/**
 * What the app does with such a file when it opens. The change of one that is behind fails, unless
 * what it adds was taken out of the file.
 */
function openFile() {
  const { structure, saved, received, isTakenBack } = phone();
  if (structure > OWN && fault === 'writes in a newer file') {
    change(({ writes }) => ({ writes: writes + 1 }));
  }
  if (structure === OWN) return;
  if (fault === 'loses one in the change') change(() => ({ saved: saved.slice(1) }));
  if (fault === 'forgets a receipt in the change') {
    change(() => ({ saved: [...saved, ...received.slice(-1)], received: received.slice(0, -1) }));
  }
  const isChanged = isTakenBack
    ? fault !== 'the change fails'
    : fault === 'the change comes to its end';
  if (isChanged) change(() => ({ structure: OWN, isTakenBack: false }));
}

/** One batch after the other over this connection, for as long as answers come. */
async function sendAll(ask, { next, keep, reached }) {
  let receipts = 0;
  let isThere = true;
  while (isThere && next().length > 0) {
    const batch = next();
    if (fault === 'believes without an answer') batch.forEach(keep);
    const answer = await ask(batch);
    isThere = answer !== null && fault !== 'leaves some behind';
    for (const id of answer ?? []) {
      await pause(RECEIPT_MS);
      // The first receipt that cannot be written ends the run.
      if (phone().isFull && fault !== 'keeps a receipt somehow') return false;
      if (next().includes(id)) keep(id);
      reached((receipts += 1));
    }
  }
  return isThere;
}

/**
 * After the households: which of them are in a copy, and what time it is. What was due by the time
 * before is asked for, and goes where the server says that it has it.
 */
async function checkIn(ask) {
  const { secured: before, heard } = phone();
  const due = Object.keys(before).filter((id) => before[id] <= heard);
  const answer = await ask({ due });
  if (answer === null) return;
  const days = fault === 'lets go a day too soon' ? 6 : 7;
  change(({ received, secured, trimmed }) => {
    const isSafe = (id) => answer.inCopy.includes(id) && fault !== 'believes no marker';
    const later = Object.fromEntries(
      received.filter(isSafe).map((id) => [id, answer.time + days * DAY]),
    );
    const goes = fault === 'never lets go' ? [] : answer.holds;
    const stays = Object.entries({ ...secured, ...later }).filter(([id]) => !goes.includes(id));
    const summaries = fault === 'forgets what it let go' ? [] : goes;
    return {
      received: received.filter((id) => !isSafe(id)),
      secured: Object.fromEntries(stays),
      trimmed: [...trimmed, ...summaries],
      heard: Math.max(heard, answer.time),
    };
  });
}

/**
 * The app sends the oldest first and one batch at a time. `reached` hears how far it is: at the
 * server, with a request on its way, and after each receipt. What members before have left goes
 * after that. Gives how the run ended, in the app's own word.
 */
export async function send(reached = () => undefined, { checksIn = false } = {}) {
  openFile();
  change(() => ({ says: isClosed() && fault !== 'says nothing of a newer file' ? NEWER : '' }));
  // `adb reverse` goes on in aeroplane mode, so that is no reason not to.
  const road = phone().road ?? Number(process.env.FAKE_IPHONE ?? 0);
  if (road === 0 || fault === 'the button is dead') return 'failed';
  if (isClosed() && fault !== 'asks beside a newer file') return 'failed';
  const left = Object.values(phone().others).some(({ saved }) => saved.length > 0);
  if (phone().saved.length === 0 && !left && !checksIn) return 'all_sent';
  const isOpen = existsSync(open);
  const socket = isOpen ? connect(open) : connect(road, '127.0.0.1');
  socket.on('error', () => undefined);
  const answers = createInterface({ input: socket })[Symbol.asyncIterator]();
  /** Null where the connection was lost. */
  const ask = async (what) => {
    await new Promise((gone) => socket.write(`${JSON.stringify(what)}\n`, gone));
    if (Array.isArray(what)) reached('asked');
    const { value } = await answers.next().catch(() => ({}));
    return value === undefined ? null : JSON.parse(value);
  };
  // A server whose certificate does not count yet is asked for nothing. Over a connection that was
  // open before nobody looks at it again.
  if (!isOpen && isDateWrong()) {
    socket.destroy();
    change(() => ({ says: fault === 'says nothing of the date' ? '' : CHECK_DATE }));
    return fault === 'blames the network' ? 'failed' : 'certificate_date';
  }
  let isThere = (await ask('hello')) !== null;
  isThere &&= phone().trusts;
  if (isThere) reached('there');
  isThere &&= await sendAll(ask, {
    reached,
    next: () => phone().saved.slice(0, BATCH),
    keep: (id) =>
      change(({ saved, received }) => ({
        saved: saved.filter((one) => one !== id),
        received: [...received, id],
      })),
  });
  const isLeftOut = fault === 'forgets the member before';
  for (const member of isThere && !isLeftOut ? Object.keys(phone().others) : []) {
    const onCredential = (ids) => ask(fault === 'goes in the wrong name' ? ids : { ids });
    isThere &&= await sendAll(onCredential, {
      reached,
      next: () => phone().others[member].saved.slice(0, BATCH),
      keep: (id) =>
        change(({ others }) => {
          const { saved, held } = others[member];
          const theirs = { saved: saved.filter((one) => one !== id), held: [...held, id] };
          return { others: { ...others, [member]: { ...others[member], ...theirs } } };
        }),
    });
  }
  if (isThere) await checkIn(ask);
  socket.destroy();
  if (isThere) await leaveConnection(road);
  return isThere ? 'all_sent' : 'failed';
}
