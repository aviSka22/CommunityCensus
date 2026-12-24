import { useCallback, useState } from 'react';

import { localStore } from '@/services/local-store';
import { places } from '@/services/places/app-places';
import type { RecordStore } from '@/services/record-store/store';
import { engine } from '@/services/sending';

import { beginChange, type BegunChange } from './change';
import { useEntries, useStored, type ReadAgain } from './index';
import { readList, type EntryList } from './list';
import type { Chip } from './member-word';
import { PAGE, type EntriesRead } from './read';
import { readRecord, type OpenedRecord } from './record';

export type { BegunChange } from './change';
export type { EntryLine, EntryList } from './list';
export type { FamilySaid, OpenedRecord } from './record';

/** My entries under one chip or all of them, and as many more as the member goes down for. */
export function useEntryList(
  chip: Chip | null,
  isInFront: boolean,
): ReadAgain<EntryList> & { readonly more: () => void } {
  const [most, setMost] = useState(PAGE);
  const look = useCallback(
    (entries: EntriesRead) => readList({ entries, places, now: new Date() }, chip, most),
    [chip, most],
  );
  const list = useEntries(look, isInFront);
  const { state } = list;
  const [shown, hasMore] =
    state === 'ready' ? [list.read.lines.length, list.read.hasMore] : [0, false];
  return {
    ...list,
    more: useCallback(() => {
      // Not once more while these are on their way.
      if (hasMore) setMost((before) => Math.max(before, shown + PAGE));
    }, [hasMore, shown]),
  };
}

/** One saved household by its ID. `read` is null where this phone holds no such one. */
export function useRecord(id: string, isInFront: boolean): ReadAgain<OpenedRecord | null> {
  const look = useCallback(
    (records: RecordStore) => readRecord({ records, places, forms: localStore.forms() }, id),
    [id],
  );
  return useStored(look, isInFront);
}

/**
 * Opens a saved household to be changed. The form then has to be opened on it (`flow.resume`):
 * while its change is open, the household is not sent.
 */
export async function changeRecord(id: string): Promise<BegunChange> {
  const records = localStore.records();
  if (records === null) return 'failed';
  return beginChange({ records, whenSettled: engine.whenSettled }, id);
}

/** The change that was opened just now is not wanted after all. One with anything changed stays. */
export async function leaveChange(id: string): Promise<void> {
  await localStore
    .records()
    ?.eraseEmptyChange(id)
    .catch(() => undefined);
}

/** Gives up the change that is open. The household stays as it was saved. Says whether it is gone. */
export async function giveUpChange(id: string): Promise<boolean> {
  try {
    await localStore.records()?.discardChangeDraft(id);
    return localStore.records() !== null;
  } catch {
    return false;
  }
}
