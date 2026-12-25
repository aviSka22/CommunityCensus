import type { WaitingRecord } from '@/services/record-store/entries';

import type { EntriesRead } from './read';

/** What Home says of the member's households. Numbers only: no family is named there. */
export interface HomeCounts {
  readonly own: number;
  readonly waiting: number;
  readonly needAttention: number;
  readonly lastSyncAt: string | null;
  /** Of other members on this phone. */
  readonly othersWaiting: number;
}

export const readHome = async (entries: EntriesRead): Promise<HomeCounts> => ({
  own: await entries.own(),
  waiting: await entries.waiting(),
  needAttention: (await entries.counts()).needs_attention,
  lastSyncAt: await entries.lastSyncAt(),
  othersWaiting: entries.othersWaiting(),
});

/** What the sending of the member's households has come to. */
export interface SyncDetails {
  readonly waiting: number;
  readonly lastSyncAt: string | null;
  /** The oldest first, as they are sent. */
  readonly records: readonly WaitingRecord[];
  /** Those of the waiting ones that stand in no list: their file was set aside (PA-47). */
  readonly kept: number;
}

export async function readSyncDetails(entries: EntriesRead): Promise<SyncDetails> {
  const records = await entries.waitingRecords();
  const waiting = await entries.waiting();
  const lastSyncAt = await entries.lastSyncAt();
  return { waiting, lastSyncAt, records, kept: Math.max(waiting - records.length, 0) };
}

/** What came back last for one household, as far as it is of use to its member. */
export type LastAnswer = 'no_answer' | 'busy' | 'sign_in' | 'not_taken';

/** The codes of `sync_attempt.last_answer`. Every other one says that the household was not taken. */
const ANSWERS: Readonly<Record<string, LastAnswer>> = {
  out_of_reach: 'no_answer',
  too_slow: 'no_answer',
  unreadable: 'no_answer',
  busy: 'busy',
  sign_in: 'sign_in',
  sign_in_required: 'sign_in',
  session_expired: 'sign_in',
  no_session: 'sign_in',
};
/** With a receipt. The server has lost the household since (S17). */
const TAKEN: readonly string[] = ['received', 'held', 'already_held'];

/** Null where the server had taken it: that it goes again now is no refusal, and nobody's fault. */
export function lastAnswerOf(code: string): LastAnswer | null {
  if (TAKEN.includes(code)) return null;
  return Object.hasOwn(ANSWERS, code) ? (ANSWERS[code] ?? 'not_taken') : 'not_taken';
}
