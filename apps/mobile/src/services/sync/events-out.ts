import type { components } from '@/network/generated/api-types';
import { readStatus, writeStatus } from '@/services/record-store/phone-status';
import type { Transaction } from '@/storage/database';

import { CHECKIN_STRUCTURE, type AnswerPart } from './answer-part';
import { lostTrimmed, markersIn } from './checkin-markers';

/** What happened on this phone and has to be told once. IDs, codes and counts only. */
export type PhoneEvent = components['schemas']['CheckinReport']['events'][number];

/** The most households that the server takes in one event. */
const MOST_IN_ONE = 500;
/**
 * So long the server can still lose what it said that it has: a restore begins from a copy, and
 * that is never older.
 */
const KEPT_MS = 8 * 24 * 60 * 60 * 1000;

const add = (
  transaction: Transaction,
  { event_id: eventId, kind, detail }: PhoneEvent,
  madeAt: string,
): Promise<void> =>
  transaction.run(
    `INSERT INTO phone_event_out (event_id, kind, detail, made_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (event_id) DO NOTHING`,
    eventId,
    kind,
    JSON.stringify(detail),
    madeAt,
  );

export interface MakingEvents {
  readonly newId: () => string;
  readonly now: string;
  /** What the phone knows beside the file, with the ID that each keeps until the server has it. */
  readonly beside: readonly PhoneEvent[];
}

/**
 * What was only counted until now becomes an event, and the count begins again: both or neither, in
 * the transaction of the report. An event stays until the server says that it has it.
 */
export async function makeEvents(
  transaction: Transaction,
  { newId, now, beside }: MakingEvents,
): Promise<void> {
  for (const event of beside) await add(transaction, event, now);

  const count = Number((await readStatus(transaction, 'failed_receipts')) || 0);
  if (count > 0) {
    await add(transaction, { event_id: newId(), kind: 'failed_receipts', detail: { count } }, now);
    await writeStatus(transaction, 'failed_receipts', '0');
  }

  const lost = await lostTrimmed(transaction);
  for (let at = 0; at < lost.length; at += MOST_IN_ONE) {
    const detail = { record_ids: lost.slice(at, at + MOST_IN_ONE) };
    await add(transaction, { event_id: newId(), kind: 'trimmed_above_floor', detail }, now);
  }
  if (lost.length > 0) await writeStatus(transaction, 'trimmed_above_floor', '');
}

/** What the server has not said that it has, the oldest first. */
export async function eventsToTell(
  from: Pick<Transaction, 'all'>,
  most: number,
): Promise<readonly PhoneEvent[]> {
  const rows = await from.all<{ event_id: string; kind: string; detail: string }>(
    `SELECT event_id, kind, detail FROM phone_event_out WHERE acked_at IS NULL
     ORDER BY made_at, rowid LIMIT ?`,
    most,
  );
  return rows.map((row) => ({ ...row, detail: JSON.parse(row.detail) }) as PhoneEvent);
}

export const applyEventsAck: AnswerPart = async (
  transaction,
  { answer, structure, epochBefore, now },
) => {
  if (structure < CHECKIN_STRUCTURE) return;
  const longAgo = `${new Date(Date.parse(now) - KEPT_MS).toISOString().slice(0, 19)}Z`;
  await transaction.run('DELETE FROM phone_event_out WHERE acked_at < ?', longAgo);
  if ((await markersIn(transaction)).epoch > epochBefore) {
    // The server was put back to an earlier day, and may not have them any more.
    await transaction.run('UPDATE phone_event_out SET acked_at = NULL WHERE acked_at IS NOT NULL');
  }
  for (const eventId of answer.events_ack) {
    await transaction.run(
      'UPDATE phone_event_out SET acked_at = ? WHERE event_id = ? AND acked_at IS NULL',
      now,
      eventId,
    );
  }
};
