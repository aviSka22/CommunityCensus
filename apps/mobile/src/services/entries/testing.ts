import type { RecordStore } from '@/services/record-store/store';
import { finalOf, PLACE } from '@/services/record-store/testing';
import type { OpenMember } from '@/storage/member-files';
import type { Value } from '@/storage/ports';
import { setRecord } from '@/storage/testing';

/** For the tests of this service and of those above it. */
export const DAY_MS = 24 * 60 * 60 * 1000;

/** A form with its village, and with a name where one is given. */
export async function begin(store: RecordStore, name?: string): Promise<string> {
  const { recordId } = await store.createDraft(1, 'meeting');
  await store.putProgress(recordId, { atHome: 'yes' });
  await store.putPlace(recordId, PLACE);
  if (name !== undefined) await store.putAnswer(recordId, null, 'head_name', name);
  return recordId;
}

/** A household that says its name and its place. */
export async function save(store: RecordStore, name = 'Anjali'): Promise<string> {
  const draftId = await begin(store, name);
  await store.save(draftId, finalOf({ head_name: name }));
  return draftId;
}

/** What S16 and S17 write down of a household. */
export const become = (
  { database }: Pick<OpenMember, 'database'>,
  recordId: string,
  columns: Readonly<Record<string, Value>>,
): Promise<void> => setRecord(database, recordId, columns);

/** By their name, which is that of their head too. */
const KINDS: readonly (readonly [string, Readonly<Record<string, Value>>])[] = [
  ...[1, 2, 3].map((one) => [`saved ${one}`, {}] as const),
  ...[1, 2, 3, 4].map((one) => [`received ${one}`, { state: 'received' }] as const),
  ['held', { state: 'held', hold_reason: 'no_live_sign_in' }],
  ['secured, held before', { state: 'secured', hold_reason: 'not_bound_phone' }],
  ['stuck', { stuck: 1 }],
  ['change not sent', { state: 'received', change_not_sent: 1 }],
  ...[1, 2].map((one) => [`trimmed ${one}`, { state: 'trimmed' }] as const),
];

export interface MixedParts {
  readonly store: RecordStore;
  readonly member: Pick<OpenMember, 'database'>;
  /** Moves the clock of the phone on. */
  readonly later: (ms: number) => unknown;
}

/** The fixture `entries-mixed` of stage S18: 15 of every kind. Gives their IDs by their names. */
export async function putMixed({
  store,
  member,
  later,
}: MixedParts): Promise<Readonly<Record<string, string>>> {
  const ids: Record<string, string> = {};
  ids['draft, 8 days old'] = await begin(store, 'Old');
  later(8 * DAY_MS);
  for (const [name, columns] of KINDS) {
    later(60_000);
    const id = await save(store, name);
    ids[name] = id;
    if (Object.keys(columns).length > 0) await become(member, id, columns);
  }
  later(60_000);
  ids['draft'] = await begin(store);
  return ids;
}
