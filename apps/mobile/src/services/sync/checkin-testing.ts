import { randomUUID } from 'node:crypto';

import { openStoreOn } from '@/services/record-store/testing';
import type { Changed } from '@/services/record-store/tools';
import { createTools } from '@/services/record-store/tools';
import type { Step } from '@/storage/migrations/runner';
import { STEPS } from '@/storage/migrations/steps';
import { PhoneFolder } from '@/storage/node/phone';

import type { CheckinAnswer } from './answer-part';
import { applyAnswer } from './checkin-answer';
import type { TrustedKeys } from './keys';

/** For the tests of the check-in: what the server says where nothing is new. */
export const answerWith = (more: Partial<CheckinAnswer> = {}): CheckinAnswer => ({
  server_time: '2027-03-08T06:12:49.120000Z',
  ledger_epoch: 1,
  report_counter: 1,
  events_ack: [],
  resend: [],
  ...more,
});

export type Status = NonNullable<CheckinAnswer['statuses']>[number];
/** The server's later word on one household, from this entry of the ledger. */
export const said = (record_id: string, status: string, ledger_no: number, reason?: string) =>
  ({ record_id, status, ledger_no, reason_code: reason ?? null }) as Status;

/** The file of one member, open, with what the check-in works with beside its households. */
export async function openToCheckIn(
  phone = new PhoneFolder(),
  { memberId, steps = STEPS }: { memberId?: string; steps?: readonly Step[] } = {},
) {
  const clock = { time: new Date('2027-03-08T06:12:50Z'), now: () => clock.time };
  const { index, member, store } = await openStoreOn(phone, memberId, steps, clock);
  const told: Changed[] = [];
  const file = createTools(member, clock, (what) => told.push(what));
  return {
    ...{ phone, index, member, store, file, clock, told },
    /** Applies an answer, and says what it changed. */
    async hear(more: Partial<CheckinAnswer>, keys: TrustedKeys = new Map()) {
      const changed = new Set<string>();
      const answer = answerWith(more);
      await applyAnswer(file, { answer, keys, changed: (what) => changed.add(what) });
      return [...changed].sort();
    },
    status: async () =>
      Object.fromEntries(
        (
          await member.database.all<{ key: string; value: string }>('SELECT * FROM phone_status')
        ).map(({ key, value }) => [key, value]),
      ) as Readonly<Record<string, string>>,
  };
}

export const newId = (): string => randomUUID();
