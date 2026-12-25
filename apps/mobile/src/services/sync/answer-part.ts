import type { components } from '@/network/generated/api-types';
import type { StoreTools } from '@/services/record-store/tools';
import type { Transaction } from '@/storage/database';
import type { SendableFile } from '@/storage/lending';

import type { TrustedKeys } from './keys';

export type CheckinAnswer = components['schemas']['CheckinAnswer'];

/** One open file of a member. Of one that is only lent nobody is told anything (PA-47). */
export type CheckinFile = StoreTools<SendableFile>;

/**
 * The first structure with what the check-in added. A file that is only lent is never changed in its
 * structure, so that of a member who does not come back can stay below it. It still hears of a
 * restore, and what is lost at the server still goes again from it.
 */
export const CHECKIN_STRUCTURE = 7;

/** What every part of an answer works with. */
export interface Applying {
  /** As it came. What is absent was not told: it is never a 0, a no or an empty list. */
  readonly answer: CheckinAnswer;
  readonly keys: TrustedKeys;
  readonly structure: number;
  /** On the phone's clock, to the second. Nothing is decided by it. */
  readonly now: string;
  /** The epoch of the server's ledger that the file went by before this answer. */
  readonly epochBefore: number;
  /**
   * `records`: a household has another state, or another word of the server. `saved`: one waits to be
   * sent again. It is told once, when everything is on the storage.
   */
  readonly changed: (what: 'records' | 'saved') => void;
}

/**
 * One part of the answer, written into one file. All of them are one transaction: where one fails,
 * the file is as if no answer had come, and the next check-in brings it all again. Each takes only
 * what goes forward, and leaves the rest as it stands.
 */
export type AnswerPart = (transaction: Transaction, applying: Applying) => Promise<void>;
