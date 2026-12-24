import { NoAnswer, NoSignIn, ServerError } from '@/network/errors';
import type { Ending, Outgoing, Sending } from '@/services/record-store/sending';

import { answersIn, codeIn, isBusy, takeAnswer, type Outcome } from './answers';
import { toBase64 } from './base64';
import { BATCH_BYTES, createBatchSize, type BatchSize } from './batching';
import type { TrustedKeys } from './keys';
import type { Transport, Way } from './transport';

/** The server's answers after which the credential takes over (security.md, section 4). */
const CREDENTIAL_NOW: readonly string[] = [
  'member_switched_off',
  'frozen',
  'phone_replaced',
  'phone_lost',
];
/** Where a busy server names no time, and the longest that one is believed. */
const BUSY_SECONDS = 30;
const LONGEST_BUSY_SECONDS = 3600;

/** What became of the households that were in a request with an answer. */
export interface Counts {
  readonly received: number;
  readonly held: number;
  /** A receipt came for them and failed a check, so they stayed. */
  readonly failedChecks: number;
  /** The server took them for later, or they are damaged, so they stayed. */
  readonly stayed: number;
}
export const NONE: Counts = { received: 0, held: 0, failedChecks: 0, stayed: 0 };
export const plus = (some: Counts, more: Counts): Counts => ({
  received: some.received + more.received,
  held: some.held + more.held,
  failedChecks: some.failedChecks + more.failedChecks,
  stayed: some.stayed + more.stayed,
});

/** One run, when it is over. */
export interface Run extends Counts {
  readonly memberId: string;
  readonly ending: Ending;
}

/** The households of one open file. */
export interface FileToSend {
  readonly memberId: string;
  readonly sending: Sending;
  /** On what a request for them goes. Asked for each one: a sign-in may come in between. */
  readonly way: () => Way;
}

/** What a run knows while it goes from batch to batch, and from file to file. */
export interface Course {
  readonly size: BatchSize;
  /** Every household that this run has taken. Each is tried once in a run (PA-51). */
  readonly tried: Set<string>;
  /** Those that wait for the others: the run before could do nothing for them. */
  readonly leaveOut?: ReadonlySet<string>;
  /** Ends the request that is on its way. */
  readonly signal?: AbortSignal;
  /**
   * A receipt of a newer ledger than the phone's counts against nobody yet. The file is left at
   * once, so that the server can be asked what it means (PA-33).
   */
  readonly mayBeNewer?: boolean;
  /** The server's word that the session is over. From here on the credential takes over. */
  readonly onSessionOver?: (word: string) => void;
  /** Whether the date of this phone is wrong, by the newest time that a receipt in the file has. */
  readonly isDateWrong?: (newest: string | null) => boolean;
  /** A request goes, and later all that came of it is on the storage. */
  readonly onRequest?: (recordIds: readonly string[]) => void;
  readonly onSettled?: (recordIds: readonly string[]) => void;
}

/** Why no other household would fare better now, of whatever file. */
export type CutOff = NoAnswer['reason'] | 'busy' | 'server';

/** How it went with one file. */
export interface Sent extends Counts {
  readonly ending: Ending;
  /** Null where the run may go on: with this file if anything is left in it, or with the next. */
  readonly cutOff: CutOff | null;
  /** A busy server is not to be asked again before so many seconds. */
  readonly busySeconds: number | null;
  /** For these the server had no time, or there was no answer in time. */
  readonly putOff: readonly string[];
  /** Their receipts are of a newer ledger. They are in none of the counts. */
  readonly ofNewerLedger: readonly string[];
}

export interface BatchParts {
  readonly transport: Pick<Transport, 'send'>;
  readonly keys: TrustedKeys;
}

/** Null for any trouble that has nothing to do with who is asking. */
export function wordThatItIsOver(error: unknown): string | null {
  if (error instanceof NoSignIn) return 'no_session';
  if (!(error instanceof ServerError)) return null;
  const isOver =
    error.status === 401 || (error.status === 403 && CREDENTIAL_NOW.includes(error.code));
  return isOver ? (codeIn(error.code) ?? 'session_expired') : null;
}

const secondsIn = (said: unknown): number =>
  typeof said === 'number' && said > 0 ? Math.min(said, LONGEST_BUSY_SECONDS) : BUSY_SECONDS;

const itemOf = ({ recordId, rev, hash, bytes }: Outgoing) => ({
  record_id: recordId,
  rev,
  payload_hash: hash,
  payload: toBase64(bytes),
});
const idOf = ({ recordId }: Outgoing) => recordId;

const COUNTED: Readonly<Record<Exclude<Outcome, 'newerLedger'>, keyof Counts>> = {
  received: 'received',
  held: 'held',
  stayed: 'stayed',
  busy: 'stayed',
  failedChecks: 'failedChecks',
};

/**
 * Sends what waits in one file (sync-protocol, sections 4 to 6): the oldest first, one request at a
 * time, each household once. It goes on while the server answers, also where one stays, and it never
 * fails: how it went is in what it gives. Whatever has no stored receipt is Saved, and goes again.
 */
export async function sendFrom(
  { memberId, sending, way }: FileToSend,
  { transport, keys }: BatchParts,
  course: Course,
): Promise<Sent> {
  const { size, tried, leaveOut, signal, mayBeNewer = false } = course;
  const counts = { ...NONE };
  const putOff: string[] = [];
  const ofNewerLedger: string[] = [];
  let cutOff: CutOff | null = null;
  let busySeconds: number | null = null;

  /** Heard before anything is written down: a full phone can write nothing. */
  function leaveAlone(said: unknown): void {
    cutOff = 'busy';
    busySeconds = Math.max(busySeconds ?? 0, secondsIn(said));
  }

  /** The credential goes only when the server has said that it is time, and then alone. */
  async function ask(batch: readonly Outgoing[]): Promise<unknown> {
    const items = batch.map(itemOf);
    const first = way();
    try {
      return await transport.send(memberId, first, items, signal);
    } catch (error) {
      const word = first === 'session' ? wordThatItIsOver(error) : null;
      if (word === null) throw error;
      course.onSessionOver?.(word);
      return transport.send(memberId, 'credential', items, signal);
    }
  }

  /** The server took nothing of it. Null: that is so of one household alone, and the others go. */
  async function refused(error: ServerError, ids: readonly string[]): Promise<Ending | null> {
    const { status } = error;
    const code = codeIn(error.code) ?? 'unreadable';
    if (status === 413 && ids.length === 1) {
      await sending.noteFailure(ids, { code, countsAgainstIt: true });
      counts.stayed += 1;
      return null;
    }
    // The credential of this one member. That of another may well do.
    const isOver = wordThatItIsOver(error) !== null;
    if (!isOver) cutOff = 'server';
    if (status === 413) size.shrink();
    if (status === 429 || status === 503) leaveAlone(error.retryAfterSeconds);
    await sending.noteFailure(ids, { code, countsAgainstIt: false });
    return isOver && status === 401 ? 'sign_in_needed' : 'failed';
  }

  /** The request came to nothing, or to nothing that can be used. */
  async function without(error: unknown, ids: readonly string[]): Promise<Ending | null> {
    if (error instanceof NoSignIn) return 'sign_in_needed';
    if (error instanceof ServerError) return refused(error, ids);
    if (!(error instanceof NoAnswer)) throw error;
    const { reason } = error;
    cutOff = reason;
    // The phone itself has ended it. That was no try of these households.
    if (reason === 'stopped') return 'failed';
    if (reason === 'too_slow') {
      size.shrink();
      putOff.push(...ids);
    }
    await sending.noteFailure(ids, { code: reason, countsAgainstIt: false });
    const isDateWrong =
      reason === 'out_of_reach' && course.isDateWrong?.(await sending.serverTime()) === true;
    return isDateWrong ? 'certificate_date' : 'failed';
  }

  /** One request, and what came of it. Null: the next one may go. */
  async function request(batch: readonly Outgoing[]): Promise<Ending | null> {
    const ids = batch.map(idOf);
    let reply: unknown;
    try {
      reply = await ask(batch);
    } catch (error) {
      return without(error, ids);
    }
    const answers = answersIn(reply, batch);
    if (answers === null) return without(new NoAnswer('unreadable'), ids);
    size.grow();
    for (const [at, said] of answers.entries()) {
      if (!isBusy(said)) continue;
      putOff.push(...ids.slice(at, at + 1));
      leaveAlone(said['retry_after_seconds']);
    }
    for (const [at, recordId] of ids.entries()) {
      const outcome = await takeAnswer({ sending, keys, mayBeNewer }, recordId, answers[at] ?? {});
      if (outcome === 'newerLedger') ofNewerLedger.push(recordId);
      else counts[COUNTED[outcome]] += 1;
    }
    return cutOff === null && ofNewerLedger.length === 0 ? null : 'some_left';
  }

  /** Damaged bytes are never sent. The household stays, and goes on being counted as waiting. */
  async function onlyWhole(batch: readonly Outgoing[]): Promise<readonly Outgoing[]> {
    const whole: Outgoing[] = [];
    for (const one of batch) {
      if (await sending.isWhole(one)) {
        whole.push(one);
        continue;
      }
      await sending.noteFailure([one.recordId], { code: 'hash_mismatch', countsAgainstIt: true });
      counts.stayed += 1;
    }
    return whole;
  }

  async function sendAll(): Promise<Ending> {
    for (;;) {
      const except = new Set([...tried, ...(leaveOut ?? [])]);
      const batch = await sending.pick(size.now(), { bytes: BATCH_BYTES, except });
      if (batch.length === 0) {
        return counts.stayed + counts.failedChecks > 0 ? 'some_left' : 'all_sent';
      }
      const ids = batch.map(idOf);
      ids.forEach((recordId) => tried.add(recordId));
      let ending: Ending | null;
      try {
        const whole = await onlyWhole(batch);
        if (whole.length > 0) course.onRequest?.(whole.map(idOf));
        ending = whole.length === 0 ? null : await request(whole);
      } finally {
        sending.letGo(batch);
        course.onSettled?.(ids);
      }
      await sending.noteRequest();
      if (ending !== null) return ending;
    }
  }

  // Where it fails, the storage did, or the file was closed because its member has signed in.
  const ending = await sendAll().catch((): Ending => 'failed');
  return { ...counts, ending, cutOff, busySeconds, putOff, ofNewerLedger };
}

export interface SenderState {
  /** Whose households are in a request now. */
  readonly sendingFor: string | null;
  readonly last: Run | null;
}

export interface SenderParts extends BatchParts {
  /** The households of this member and of nobody else. Null while their file is not open. */
  readonly recordsOf: (memberId: string) => { readonly sending: Sending } | null;
}

export interface Sender {
  /**
   * Sends what waits, until nothing does or an attempt fails. It never fails: how it went is in
   * the `Run`. Null where another run is under way, or the member's file is not open.
   */
  runOnce(memberId: string): Promise<Run | null>;
  readonly state: () => SenderState;
  readonly subscribe: (listener: () => void) => () => void;
}

/**
 * One run for one member, without the waits, the other files and the check-in of the engine: the
 * smallest thing that sends (S09). The harness of failures drives it.
 */
export function createSender({ recordsOf, ...parts }: SenderParts): Sender {
  const listeners = new Set<() => void>();
  let state: SenderState = { sendingFor: null, last: null };
  let isRunning = false;
  /** Asked for during a run. What was saved in the meantime is found before the run ends. */
  let isAskedAgain = false;

  function become(change: Partial<SenderState>): void {
    state = { ...state, ...change };
    listeners.forEach((listener) => listener());
  }

  async function run(memberId: string, sending: Sending): Promise<Run> {
    let way: Way = 'session';
    const file: FileToSend = { memberId, sending, way: () => way };
    const course: Course = {
      size: createBatchSize(),
      tried: new Set(),
      onRequest: () => become({ sendingFor: memberId }),
      onSessionOver: () => (way = 'credential'),
    };
    let counts = NONE;
    let sent: Sent;
    do {
      isAskedAgain = false;
      sent = await sendFrom(file, parts, course);
      counts = plus(counts, sent);
      if (state.sendingFor !== null) await sending.noteRun(sent.ending).catch(() => undefined);
    } while (isAskedAgain && sent.ending === 'all_sent');
    return { memberId, ending: sent.ending, ...counts };
  }

  return {
    async runOnce(memberId) {
      if (isRunning) {
        isAskedAgain = true;
        return null;
      }
      const records = recordsOf(memberId);
      if (records === null) return null;
      isRunning = true;
      const last = await run(memberId, records.sending);
      isRunning = false;
      become({ sendingFor: null, last });
      return last;
    },
    state: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
