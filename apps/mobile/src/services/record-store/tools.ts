import type { Transaction } from '@/storage/database';
import type { SendableFile } from '@/storage/lending';
import type { OpenMember } from '@/storage/member-files';
import { StorageError, type Clock } from '@/storage/ports';

import { NotRecordable } from './serialise';
import { RecordStoreError } from './trouble';

/**
 * A draft came, went or changed. A record came or changed its state. `saved`: a household waits to
 * be sent, after a Save or because its change was given up. It is told last.
 */
export type Changed = 'drafts' | 'records' | 'saved';

/** What every part of the record store works with. */
export interface StoreTools<Opened extends SendableFile = OpenMember> {
  readonly member: Opened;
  /** On the phone's clock, to the second. */
  readonly now: () => string;
  /** Everything or nothing, and its failure in the store's own words. */
  readonly write: <T>(work: (transaction: Transaction) => Promise<T>) => Promise<T>;
  readonly tell: (what: Changed) => void;
}

export function createTools<Opened extends SendableFile>(
  member: Opened,
  clock: Clock,
  tell: StoreTools['tell'],
): StoreTools<Opened> {
  return {
    member,
    now: () => `${clock.now().toISOString().slice(0, 19)}Z`,
    async write(work) {
      try {
        return await member.database.write(work);
      } catch (error) {
        if (error instanceof NotRecordable) throw new RecordStoreError('not_recordable');
        if (!(error instanceof StorageError)) throw error;
        throw new RecordStoreError(error.trouble === 'full' ? 'storage_full' : 'storage_failed');
      }
    },
    tell,
  };
}
