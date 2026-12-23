import type { Receipt } from '@/services/record-store/types';
import type { Transaction } from '@/storage/database';

import type { Applying, CheckinAnswer, CheckinFile } from './answer-part';
import type { TrustedKeys } from './keys';

/** What the request asked about one file, and what came back. */
export interface Trimming {
  /** Its `held` is good for this one answer: it is signed with the answer's own `server_time`. */
  readonly answer: CheckinAnswer;
  readonly keys: TrustedKeys;
  /** What the request named of this file. Of nothing else does it mean anything to be left out. */
  readonly asked: readonly Receipt[];
  readonly changed: Applying['changed'];
}

/**
 * The receipts of the households whose trim time has come, as they stand in the file, the oldest
 * first. Package 17-T writes it. Until then the server is asked about none.
 */
export const dueToTrim = (
  _from: Pick<Transaction, 'all'>,
  _structure: number,
  _most: number,
): Promise<readonly Receipt[]> => Promise.resolve([]);

/**
 * After an answer is applied: one transaction for each household that was asked about. Package 17-T
 * writes it. Until then nothing is trimmed, and nothing goes again.
 */
export const trimDue = (_file: CheckinFile, _trimming: Trimming): Promise<void> =>
  Promise.resolve();
