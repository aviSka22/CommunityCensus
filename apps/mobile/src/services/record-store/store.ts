import type { SendableFile } from '@/storage/lending';
import type { OpenMember } from '@/storage/member-files';
import type { Clock, Random } from '@/storage/ports';

import { createChanging, type Changing } from './change';
import { createErasing, type Erasing } from './draft-erase';
import { createDrafts, type Drafts } from './drafts';
import { inFlightIn } from './in-flight';
import { createRecords, type Records } from './records';
import { createSaving, type Saving, type SavingParts } from './save';
import { createSending, type Sending } from './sending';
import { openStatus, type Status } from './status';
import { createTools, type Changed, type StoreTools } from './tools';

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
  /** For the check-in, and for nobody else (S17). */
  readonly checkin: StoreTools<SendableFile>;
  subscribe(listener: (what: Changed) => void): () => void;
}

/** The households of one member on this phone. It runs without a phone: every part is given. */
export async function openRecordStore(parts: RecordStoreParts): Promise<RecordStore> {
  const { member, memberId, device, clock, random, sha256 } = parts;
  const { database } = member;
  const listeners = new Set<(what: Changed) => void>();
  const tools = createTools(member, clock, (what) =>
    listeners.forEach((listener) => listener(what)),
  );
  const inFlight = inFlightIn(database);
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
    checkin: tools,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/**
 * The households of a file in which nobody is at work, only to be sent and checked in (PA-47).
 * Nothing else can be read of them, and nobody is told of them.
 */
export function openToBeSent({
  member,
  clock,
  sha256,
}: Pick<RecordStoreParts, 'clock' | 'sha256'> & { readonly member: SendableFile }): Pick<
  RecordStore,
  'sending' | 'checkin'
> {
  const checkin = createTools(member, clock, () => undefined);
  return { sending: createSending(checkin, inFlightIn(member.database), sha256), checkin };
}
