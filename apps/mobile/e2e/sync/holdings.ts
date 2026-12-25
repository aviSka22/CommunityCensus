/** What both sides hold, and whether every household is accounted for. */
import type { Held } from './server.ts';

/** The lines `check records-<id> <value>` of the self-check screen. */
export interface OnPhone {
  readonly all: number;
  /** They wait to be sent. */
  readonly saved: number;
  readonly received: number;
  /** Received too, and a leader is to look at them. */
  readonly held: number;
  /** In a copy off the server's site, as the server has signed (S17). */
  readonly secured: number;
  /** Of these only the summary is left on the phone (S17). */
  readonly trimmed: number;
  /** `20 of 20`: how many of the bytes on the phone still have their hash. */
  readonly verified: string;
  /** The steps of the unfinished forms, or `none`. */
  readonly drafts: string;
}

const LINE = 'records-';
const COUNTED = ['all', 'saved', 'received', 'held', 'secured', 'trimmed'];
/** What one request holds, where nothing has made it smaller. */
const BATCH = 20;

/** Takes the lines of one reading. Gives what they say with the last of them, and null before. */
export function readOnPhone() {
  const found = new Map<string, string>();
  return ([mark, line = '', ...value]: readonly string[]): OnPhone | null => {
    if (mark !== 'check' || !line.startsWith(LINE)) return null;
    found.set(line.slice(LINE.length), value.join(' '));
    const drafts = found.get('drafts');
    const verified = found.get('verified');
    const [all, saved, received, held, secured, trimmed] = COUNTED.map((id) => found.get(id));
    if (line !== `${LINE}drafts` || all === undefined || verified === undefined) return null;
    return {
      all: Number(all),
      saved: Number(saved),
      received: Number(received),
      held: Number(held),
      secured: Number(secured),
      trimmed: Number(trimmed),
      verified,
      drafts: drafts ?? '',
    };
  };
}

export interface Both {
  readonly phone: OnPhone;
  readonly server: Held;
}

/**
 * `entered` households were saved on this phone, and the server had `before` when it began. This
 * must be true at any moment, also just after the app was killed: none is gone, none is there
 * twice, and the phone calls none sent that the server does not hold.
 */
export function mustAccountFor(entered: number, before: number, { phone, server }: Both): void {
  const { all, saved, received, secured, trimmed, verified, drafts } = phone;
  const stored = server.stored - before;
  const sent = received + secured + trimmed;
  const whole = all - trimmed;
  const wrong = [
    ...server.problems,
    ...(all === entered ? [] : [`${all} households on the phone, not ${entered}`]),
    ...(saved + sent === all ? [] : [`${saved} wait and ${sent} are received, of ${all}`]),
    ...(verified === `${whole} of ${whole}` ? [] : [`${verified} have the bytes that were saved`]),
    ...(sent <= stored ? [] : [`${sent} received on the phone, ${stored} on the server`]),
    ...(stored <= entered ? [] : [`${stored} on the server, and only ${entered} were entered`]),
    ...(server.held === 0 ? [] : [`${server.held} are held`]),
    ...(drafts === 'none' ? [] : [`an unfinished form at ${drafts}`]),
  ];
  if (wrong.length > 0) throw new Error(wrong.join('; '));
}

/** Every household is with the server, and the phone knows it. */
export function mustAllBeSent(entered: number, before: number, both: Both): void {
  mustAccountFor(entered, before, both);
  const { phone, server } = both;
  if (phone.saved === 0 && server.stored - before === entered) return;
  throw new Error(
    `${phone.saved} of ${entered} still wait, and ${server.stored - before} are on the server`,
  );
}

/** What a kill while the phone was sending has left. */
export type Fate =
  /** Nothing that can be counted: the server had stored nothing new. */
  | 'unchanged'
  /** The server had stored households, and the phone had not kept one receipt. */
  | 'unanswered'
  /** The phone had kept some of the receipts. */
  | 'partly';

/** So many receipts of the last request with an answer were kept, or 0 where all of them were. */
export const keptOfTheLast = (before: Both, after: Both): number =>
  (after.phone.received - before.phone.received) % BATCH;

/** Null where nothing waited any more, so that the kill came after the end of the sending. */
export function fateOf(before: Both, after: Both): Fate | null {
  if (after.phone.saved === 0) return null;
  if (after.phone.received > before.phone.received) return 'partly';
  return after.server.stored > before.server.stored ? 'unanswered' : 'unchanged';
}
