import type { Database } from '@/storage/database';
import type { SendableFile } from '@/storage/lending';
import type { OpenMember } from '@/storage/member-files';
import type { Clock, Random } from '@/storage/ports';

import { createChanging, type Changing } from './change';
import { createErasing, takeBackEmptyChanges, type Erasing } from './draft-erase';
import { createDrafts, type Drafts } from './drafts';
import { createEntryQueries, type EntryQueries } from './entries';
import { createMatching, keyWhatWasHere, type Matching } from './household-keys';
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

export interface RecordStore extends Drafts, Erasing, Saving, Changing, Records, Matching, Status {
  /** Whose households these are. */
  readonly memberId: string;
  /** For the sender, and for nobody else. */
  readonly sending: Sending;
  /** For `services/entries`, where lists and counts are made of them. */
  readonly entries: EntryQueries;
  /** For the check-in, and for nobody else (S17). */
  readonly checkin: StoreTools<SendableFile>;
  subscribe(listener: (what: Changed) => void): () => void;
}

/** A member who signs in again gets a second store on the same file. A form can stand on the first. */
const known = new WeakSet<Database>();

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
  await keyWhatWasHere(tools);
  const erasing = createErasing(tools, sha256);
  if (!known.has(database)) await takeBackEmptyChanges(tools, erasing);
  known.add(database);

  return {
    memberId,
    ...createDrafts(tools, random),
    ...erasing,
    ...createSaving(tools, parts),
    ...createChanging(tools, inFlight, sha256),
    ...createRecords(database, sha256),
    ...createMatching(tools),
    ...status,
    sending: createSending(tools, inFlight, sha256),
    entries: createEntryQueries(member),
    checkin: tools,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/**
 * The households of a file in which nobody is at work, only to be sent and checked in (PA-47).
 * Nothing else can be read of them, and nobody is told of them. `isKept`: the file was set aside.
 */
export function openToBeSent({
  member,
  isKept,
  clock,
  sha256,
}: Pick<RecordStoreParts, 'clock' | 'sha256'> & {
  readonly member: SendableFile;
  readonly isKept: boolean;
}): Pick<RecordStore, 'sending' | 'checkin'> {
  const checkin = createTools(member, clock, () => undefined);
  const inFlight = inFlightIn(member.database);
  return { sending: createSending(checkin, inFlight, sha256, isKept), checkin };
}
