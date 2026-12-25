import { useCallback, useEffect, useRef, useState } from 'react';

import { localStore, useLocalStore } from '@/services/local-store';
import type { RecordStore } from '@/services/record-store/store';
import { engine } from '@/services/sending';

import { createEntriesRead, type EntriesRead } from './read';

export { CHIPS, memberWord, type Chip, type MemberWord, type Word } from './member-word';
export type { EntriesPage, EntriesRead, Entry } from './read';

const entriesIn = (records: RecordStore): EntriesRead => createEntriesRead(records, localStore);

/** The households of who is signed in. Null at a closed gate, and where nobody is. */
export function ownEntries(): EntriesRead | null {
  const records = localStore.records();
  return records === null ? null : entriesIn(records);
}

/** What a page has read of them. */
export type Read<What> =
  | { readonly state: 'loading' }
  | { readonly state: 'error' }
  | { readonly state: 'ready'; readonly read: What };
const LOADING = { state: 'loading' } as const;
export type ReadAgain<What> = Read<What> & { readonly readAgain: () => void };

/**
 * What a page shows of the member's own file, read by the phone itself, and again whenever a
 * household is saved, changed or sent, and after each run. `look` stands outside the page or is
 * remembered by it, so that it is always the same one. A page that another one covers can wait
 * until it is in front again: what was done over it is read then, also what became of the drafts.
 */
export function useStored<What>(
  look: (records: RecordStore) => Promise<What>,
  isInFront: boolean,
): ReadAgain<What> {
  // Another member has other households: the store is asked for at each change of the gate.
  useLocalStore();
  const records = localStore.records();
  const [now, setNow] = useState<{ of: typeof records; read: Read<What> }>({
    of: records,
    read: LOADING,
  });
  /** How often it was asked for, and which of these readings stands on the page. */
  const readings = useRef({ asked: 0, shown: 0 });
  const readAgain = useCallback(() => {
    const mine = (readings.current.asked += 1);
    const become = (read: Read<What>) => {
      // One that was asked for later can be there sooner: that of a chip which has fewer of them.
      if (mine < readings.current.shown) return;
      readings.current.shown = mine;
      // Someone else may have signed in meanwhile. Their own households are on their way.
      if (localStore.records() === records) setNow({ of: records, read });
    };
    if (records === null) become({ state: 'error' });
    else {
      look(records).then(
        (read) => become({ state: 'ready', read }),
        () => become({ state: 'error' }),
      );
    }
  }, [records, look]);

  useEffect(() => {
    if (!isInFront) return;
    readAgain();
    // The store tells of its own file only. Others are sent from too: those that were set aside
    // (PA-47), those of other members, and the one that was open before a new sign-in.
    const ends = [
      engine.subscribe((event) => {
        if (event?.kind === 'run_finished') readAgain();
      }),
      records?.subscribe((what) => {
        if (what === 'records') readAgain();
      }),
    ];
    return () => ends.forEach((end) => end?.());
  }, [readAgain, records, isInFront]);

  // Nor does what was read for the member before stand there until then.
  return { ...(now.of === records ? now.read : LOADING), readAgain };
}

/** What is counted and listed of the member's households. */
export function useEntries<What>(
  look: (entries: EntriesRead) => Promise<What>,
  isInFront = true,
): ReadAgain<What> {
  return useStored(
    useCallback((records: RecordStore) => look(entriesIn(records)), [look]),
    isInFront,
  );
}
