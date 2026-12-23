import type { OpenMember } from '@/storage/member-files';
import { StorageError, type Clock, type Random } from '@/storage/ports';

import { createChanging, type Changing } from './change';
import { createErasing, type Erasing } from './draft-erase';
import { createDrafts, type Drafts } from './drafts';
import { createInFlight } from './in-flight';
import { createRecords, type Records } from './records';
import { createSaving, type Saving, type SavingParts } from './save';
import { createSending, type Sending } from './sending';
import { NotRecordable } from './serialise';
import { openStatus, type Status } from './status';
import type { Changed, StoreTools } from './tools';
import { RecordStoreError } from './trouble';

export type { Changed } from './tools';
export { RecordStoreError, type RecordStoreTrouble } from './trouble';

export interface RecordStoreParts extends SavingParts {
  readonly member: OpenMember;
  readonly clock: Clock;
  readonly random: Random;
}

export interface RecordStore extends Drafts, Erasing, Saving, Changing, Records, Status {
  /** Whose households these are. */
  readonly memberId: string;
  /** For the sender, and for nobody else. */
  readonly sending: Sending;
  subscribe(listener: (what: Changed) => void): () => void;
}

/** The households of one member on this phone. It runs without a phone: every part is given. */
export async function openRecordStore(parts: RecordStoreParts): Promise<RecordStore> {
  const { member, memberId, device, clock, random, sha256 } = parts;
  const { database } = member;
  const listeners = new Set<(what: Changed) => void>();
  const tools: StoreTools = {
    member,
    now: () => `${clock.now().toISOString().slice(0, 19)}Z`,
    async write(work) {
      try {
        return await database.write(work);
      } catch (error) {
        if (error instanceof NotRecordable) throw new RecordStoreError('not_recordable');
        if (!(error instanceof StorageError)) throw error;
        throw new RecordStoreError(error.trouble === 'full' ? 'storage_full' : 'storage_failed');
      }
    },
    tell: (what) => listeners.forEach((listener) => listener(what)),
  };
  const inFlight = createInFlight();
  const status = await openStatus(tools, device.code);
  // The app may have been ended right after a family's draft was erased.
  await database.emptyLog();

  return {
    memberId,
    ...createDrafts(tools, random),
    ...createErasing(tools),
    ...createSaving(tools, parts),
    ...createChanging(tools, inFlight, sha256),
    ...createRecords(database, sha256),
    ...status,
    sending: createSending(tools, inFlight, sha256),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
