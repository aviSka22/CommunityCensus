import type { Ending } from '@/services/record-store/sending';

import type { BatchSize } from './batching';
import type { OtherFile, OtherFiles, OtherMembers } from './other-members';
import {
  NONE,
  plus,
  sendFrom,
  type BatchParts,
  type Counts,
  type Course,
  type FileToSend,
  type Sent,
} from './sender';

export interface OneRunParts extends BatchParts, Pick<Course, 'isDateWrong'> {
  readonly size: BatchSize;
  /** Ends the run, and with it the request that is on its way. */
  readonly signal: AbortSignal;
  /** The file in which a member is at work. Null where nobody is signed in. */
  readonly own: (FileToSend & Pick<Course, 'onSessionOver'>) | null;
  readonly others: OtherMembers & Pick<OtherFiles, 'open'>;
  /** The run before came to nothing with these, so they go after everything else. */
  readonly putOff: ReadonlySet<string>;
  /** Asks the server what a newer ledger means (PA-33). Null where nobody can ask it that. */
  readonly askOfLedger: (() => Promise<void>) | null;
  /** `isOwn`: they are of the file in which the member is at work. */
  readonly onRequest: (recordIds: readonly string[], isOwn: boolean) => void;
  readonly onSettled: (recordIds: readonly string[], isOwn: boolean) => void;
}

/** What a run has found out so far. */
export interface Found {
  /** Of who is signed in, also from their files that were set aside. */
  readonly counts: Counts;
  readonly ending: Ending;
  /** Anything was asked for, for whomever, and for who is signed in. */
  readonly hasAsked: boolean;
  readonly hasAskedForOwn: boolean;
  /** The server has taken a household, of whomever. */
  readonly hasBrought: boolean;
  /** One is left that will be tried again, of whomever. */
  readonly isLeft: boolean;
  /** What ended the run before its time. Null where it went to its end. */
  readonly cut: Sent | null;
  /** They go after everything else in the next run. */
  readonly putOff: ReadonlySet<string>;
  /** When the first of the stuck households may be tried again. */
  readonly nextDue: string | null;
}

export interface OneRun {
  /** Sends whatever waits and was not tried in this run. */
  sendAll(): Promise<void>;
  /** Nothing has ended it before its time. */
  isGoing(): boolean;
  found(): Found;
}

interface OpenFile extends FileToSend {
  readonly signal: AbortSignal;
  close(): Promise<void>;
}

const NOBODY: ReadonlySet<string> = new Set();
/** The later one says more. */
const ENDINGS: readonly Ending[] = [
  'all_sent',
  'some_left',
  'failed',
  'certificate_date',
  'sign_in_needed',
];
const worse = (one: Ending, other: Ending): Ending =>
  ENDINGS.indexOf(other) > ENDINGS.indexOf(one) ? other : one;

/** Ends when the first of them does. */
export function either(...signals: readonly AbortSignal[]): AbortSignal {
  const one = new AbortController();
  for (const signal of signals) {
    if (signal.aborted) one.abort();
    else signal.addEventListener('abort', () => one.abort(), { once: true });
  }
  return one.signal;
}

/**
 * One run, file by file and one request at a time: the households of who is signed in, then those in
 * their files that were set aside, then those of the other members of this phone, each member on
 * their own credential (security.md, section 4). It ends where no other household would fare
 * better: without a network, and where the server is busy or down.
 */
export function createOneRun(parts: OneRunParts): OneRun {
  const { own, others, signal, putOff, askOfLedger } = parts;
  const tried = new Set<string>();
  const putOffNow = new Set<string>();
  let counts = NONE;
  let ending: Ending = 'all_sent';
  let hasAsked = false;
  let hasAskedForOwn = false;
  let hasBrought = false;
  let isLeft = false;
  let cut: Sent | null = null;
  let nextDue: string | null = null;
  let mayBeNewer = askOfLedger !== null;

  const isGoing = () => cut === null && !signal.aborted;

  /** `isRepeated`: its households of a newer ledger go once more, so they are not left yet. */
  function add(sent: Sent, isOfOwn: boolean, isRepeated: boolean): void {
    const isAnyLeft = sent.stayed + sent.failedChecks > 0;
    const how = isRepeated ? (isAnyLeft ? 'some_left' : 'all_sent') : sent.ending;
    sent.putOff.forEach((recordId) => putOffNow.add(recordId));
    if (sent.received + sent.held > 0) hasBrought = true;
    if (how !== 'all_sent') isLeft = true;
    if (sent.cutOff !== null) cut = sent;
    if (!isOfOwn) return;
    counts = plus(counts, sent);
    ending = worse(ending, how);
  }

  async function sendFile(
    open: () => Promise<OpenFile | null>,
    leaveOut: ReadonlySet<string>,
  ): Promise<Ending | null> {
    const file = await open();
    if (file === null) return null;
    const { memberId, sending } = file;
    const isOwn = sending === own?.sending;
    const isOfOwn = memberId === own?.memberId;
    const course: Course = {
      ...{ size: parts.size, tried, leaveOut, signal: file.signal, mayBeNewer },
      ...(parts.isDateWrong && { isDateWrong: parts.isDateWrong }),
      ...(isOfOwn && own.onSessionOver && { onSessionOver: own.onSessionOver }),
      onRequest(recordIds) {
        hasAsked = true;
        if (isOfOwn) hasAskedForOwn = true;
        parts.onRequest(recordIds, isOwn);
      },
      onSettled: (recordIds) => parts.onSettled(recordIds, isOwn),
    };
    const sent = await sendFrom(file, parts, course);
    const due = await sending.nextDue().catch(() => null);
    if (due !== null && (nextDue === null || due < nextDue)) nextDue = due;
    await file.close().catch(() => undefined);

    const { ofNewerLedger } = sent;
    const isRepeated = ofNewerLedger.length > 0 && sent.cutOff === null && askOfLedger !== null;
    add(sent, isOfOwn, isRepeated);
    if (!isRepeated) return sent.ending;
    // Once in a run. A second such answer counts as a receipt that failed (PA-33).
    mayBeNewer = false;
    ofNewerLedger.forEach((recordId) => tried.delete(recordId));
    await askOfLedger();
    return sendFile(open, leaveOut);
  }

  /** Without a session of its own here, a household goes on the credential of its member. */
  async function openOther(file: OtherFile): Promise<OpenFile | null> {
    const lent = await others.open(file).catch(() => null);
    if (lent === null) return null;
    const { sending, takenBack } = lent;
    return {
      memberId: file.memberId,
      sending,
      way: file.memberId === own?.memberId ? own.way : () => 'credential',
      signal: either(signal, takenBack),
      async close() {
        // From here on the phone knows without the key how many wait in it.
        await sending.noteRequest();
        await lent.close();
      },
    };
  }

  async function sendEach(leaveOut: ReadonlySet<string>): Promise<void> {
    if (own !== null && isGoing()) {
      const file: OpenFile = { ...own, signal, close: () => Promise.resolve() };
      await sendFile(() => Promise.resolve(file), leaveOut);
    }
    for (const file of others.toSend(own?.memberId ?? null)) {
      if (!isGoing()) return;
      const how = await sendFile(() => openOther(file), leaveOut);
      if (how !== null && how !== 'failed') others.looked(file);
    }
  }

  return {
    isGoing,
    async sendAll() {
      nextDue = null;
      if (putOff.size > 0) await sendEach(putOff);
      await sendEach(NOBODY);
    },
    found: () => ({
      ...{ counts, ending, hasAsked, hasAskedForOwn, hasBrought, isLeft, cut, nextDue },
      putOff: new Set([...putOffNow, ...[...putOff].filter((recordId) => !tried.has(recordId))]),
    }),
  };
}
