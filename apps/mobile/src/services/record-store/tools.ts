import type { Transaction } from '@/storage/database';
import type { OpenMember } from '@/storage/member-files';

/**
 * A draft came, went or changed. A record came or changed its state. `saved`: a household waits to
 * be sent, after a Save or because its change was given up. It is told last.
 */
export type Changed = 'drafts' | 'records' | 'saved';

/** What every part of the record store works with. */
export interface StoreTools {
  readonly member: OpenMember;
  /** On the phone's clock, to the second. */
  readonly now: () => string;
  /** Everything or nothing, and its failure in the store's own words. */
  readonly write: <T>(work: (transaction: Transaction) => Promise<T>) => Promise<T>;
  readonly tell: (what: Changed) => void;
}
