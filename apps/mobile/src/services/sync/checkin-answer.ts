import type { TrustedKeys } from './keys';
import {
  type AnswerPart,
  type Applying,
  type CheckinAnswer,
  type CheckinFile,
} from './answer-part';
import { markersIn } from './checkin-markers';
import { applyEventsAck } from './events-out';
import { applyHeard } from './heard';
import { applyFormsAnew } from './reference-run';
import { applyResend } from './resend';
import { applyMarker } from './secured';
import { applyStatuses } from './statuses';

/**
 * What an answer changes in a file, in this order. The instructions come first: they say from which
 * entry of the ledger everything after them counts.
 */
const PARTS: readonly AnswerPart[] = [
  applyResend,
  applyMarker,
  applyEventsAck,
  applyStatuses,
  applyFormsAnew,
  applyHeard,
];

export interface GivenAnswer extends Pick<Applying, 'changed'> {
  readonly answer: CheckinAnswer;
  readonly keys: TrustedKeys;
}

/** All of the answer in one file of a member, in one transaction, or nothing of it. */
export const applyAnswer = (
  { member, now, write }: CheckinFile,
  { answer, keys, changed }: GivenAnswer,
): Promise<{ readonly isNewEpoch: boolean }> => {
  const { structure } = member;
  return write(async (transaction) => {
    const { epoch: epochBefore } = await markersIn(transaction);
    const applying = { answer, keys, structure, now: now(), epochBefore, changed };
    for (const apply of PARTS) await apply(transaction, applying);
    return { isNewEpoch: (await markersIn(transaction)).epoch > epochBefore };
  });
};
