import { NoAnswer, NoSignIn, ServerError } from '@/network/errors';
import type { Ending, Outgoing, Sending } from '@/services/record-store/sending';

import { toBase64 } from './base64';
import type { TrustedKeys } from './keys';
import { checkReceipt } from './receipt-check';
import type { Transport, Way } from './transport';

/** The most that one request may hold (sync-protocol, section 4). */
export const BATCH = 20;

/** The server's three answers after which the credential takes over (security.md, section 4). */
const CREDENTIAL_NOW: readonly string[] = ['member_switched_off', 'phone_replaced', 'phone_lost'];

/** What became of the households that were in a request with an answer. */
interface Counts {
  readonly received: number;
  readonly held: number;
  /** A receipt came for them and failed a check, so they stayed. */
  readonly failedChecks: number;
  /** The server took them for later, so they stayed. */
  readonly stayed: number;
}

/** One run, when it is over. */
export interface Run extends Counts {
  readonly memberId: string;
  readonly ending: Ending;
}

export interface SenderState {
  /** Whose households are in a request now. */
  readonly sendingFor: string | null;
  readonly last: Run | null;
}

export interface SenderParts {
  /** The households of this member and of nobody else. Null while their file is not open. */
  readonly recordsOf: (memberId: string) => { readonly sending: Sending } | null;
  readonly transport: Transport;
  readonly keys: TrustedKeys;
}

export interface Sender {
  /**
   * Sends what waits, until nothing does or a household stays. It never fails: how it went is in
   * the `Run`. Null where another run is under way, or the member's file is not open.
   */
  runOnce(memberId: string): Promise<Run | null>;
  readonly state: () => SenderState;
  readonly subscribe: (listener: () => void) => () => void;
}

type Fields = Readonly<Record<string, unknown>>;

/** A word of the server is written down only where it is a code. */
const codeIn = (said: unknown): string | null =>
  typeof said === 'string' && /^[a-z][a-z_]{0,39}$/.test(said) ? said : null;

/**
 * One answer for each household that was asked about, in the same order. Anything else is no answer
 * to this request, and then nothing in it counts, not even what looks right.
 */
function answersIn(reply: unknown, batch: readonly Outgoing[]): readonly Fields[] | null {
  const items = (reply as { items?: unknown } | null | undefined)?.items;
  if (!Array.isArray(items) || items.length !== batch.length) return null;
  const areTheirs = batch.every(
    ({ recordId }, at) => (items[at] as Fields | null)?.['record_id'] === recordId,
  );
  return areTheirs ? (items as Fields[]) : null;
}

const isCredentialNow = (error: unknown): boolean =>
  error instanceof ServerError && error.status === 403 && CREDENTIAL_NOW.includes(error.code);

/**
 * The one way in which a household leaves the phone (sync-protocol, sections 4 to 6). It runs
 * without a phone: the store, the transport and the keys are given.
 */
export function createSender({ recordsOf, transport, keys }: SenderParts): Sender {
  const listeners = new Set<() => void>();
  let state: SenderState = { sendingFor: null, last: null };
  let isRunning = false;
  /** Asked for during a run. What was saved in the meantime is found before the run ends. */
  let isAskedAgain = false;

  function become(change: Partial<SenderState>): void {
    state = { ...state, ...change };
    listeners.forEach((listener) => listener());
  }

  /** Without a receipt that passes every check, the household stays as it is. */
  async function takeAnswer(
    sending: Sending,
    recordId: string,
    said: Fields,
  ): Promise<keyof Counts> {
    const { answer, reason } = said;
    if (answer !== 'received' && answer !== 'held' && answer !== 'already_held') {
      const code = (answer === 'try_later' ? codeIn(reason) : null) ?? 'unreadable';
      await sending.noteFailure([recordId], { code, countsAgainstIt: code !== 'busy' });
      return 'stayed';
    }
    const known = await sending.known(recordId);
    const receipt = checkReceipt(said['receipt'], { recordId, keys, ...known });
    if (typeof receipt === 'string') {
      const failure = { code: receipt, countsAgainstIt: true, isReceipt: true };
      await sending.noteFailure([recordId], failure);
      return 'failedChecks';
    }
    const isAgain = answer === 'already_held';
    const to = (isAgain ? said['original_answer'] : answer) === 'held' ? 'held' : 'received';
    const holdReason = to === 'held' ? codeIn(isAgain ? said['hold_reason'] : reason) : null;
    await sending.keep(receipt, { to, answer, holdReason });
    return to;
  }

  async function run(memberId: string, sending: Sending): Promise<Run> {
    const counts = { received: 0, held: 0, failedChecks: 0, stayed: 0 };
    let way: Way = 'session';

    /** The credential goes only when the server has said that it is time, and then alone. */
    async function ask(batch: readonly Outgoing[]): Promise<unknown> {
      const items = batch.map(({ recordId, rev, hash, bytes }) => ({
        record_id: recordId,
        rev,
        payload_hash: hash,
        payload: toBase64(bytes),
      }));
      try {
        return await transport.send(memberId, way, items);
      } catch (error) {
        if (way === 'credential' || !isCredentialNow(error)) throw error;
        way = 'credential';
        return transport.send(memberId, way, items);
      }
    }

    /** One request and what came of it. Null: every household in it is with the server. */
    async function sendBatch(batch: readonly Outgoing[]): Promise<Ending | null> {
      const ids = batch.map(({ recordId }) => recordId);
      const noAnswer = (code: string) => sending.noteFailure(ids, { code, countsAgainstIt: false });
      let reply: unknown;
      try {
        reply = await ask(batch);
      } catch (error) {
        if (error instanceof NoSignIn) return 'sign_in_needed';
        if (error instanceof ServerError) {
          await noAnswer(codeIn(error.code) ?? 'unreadable');
          return error.status === 401 ? 'sign_in_needed' : 'failed';
        }
        if (!(error instanceof NoAnswer)) throw error;
        await noAnswer(error.reason);
        return 'failed';
      }
      const answers = answersIn(reply, batch);
      if (answers === null) {
        await noAnswer('unreadable');
        return 'failed';
      }
      for (const [at, recordId] of ids.entries()) {
        counts[await takeAnswer(sending, recordId, answers[at] ?? {})] += 1;
      }
      return counts.failedChecks + counts.stayed > 0 ? 'some_left' : null;
    }

    /** The oldest first, one request at a time. It goes on only while every household gets through. */
    async function sendAll(): Promise<Ending> {
      let ending: Ending | null = null;
      while (ending === null) {
        const batch = await sending.pick(BATCH);
        if (batch.length === 0) return 'all_sent';
        become({ sendingFor: memberId });
        try {
          ending = await sendBatch(batch);
        } finally {
          sending.letGo(batch);
        }
        await sending.noteRequest();
      }
      return ending;
    }

    let ending: Ending;
    try {
      do {
        isAskedAgain = false;
        ending = await sendAll();
        if (state.sendingFor !== null) await sending.noteRun(ending);
      } while (ending === 'all_sent' && isAskedAgain);
    } catch {
      // The storage failed, or the file was closed because another member has signed in. What has
      // no stored receipt is Saved, and goes again.
      ending = 'failed';
    }
    return { memberId, ending, ...counts };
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
