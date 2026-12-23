import { useCallback, useEffect, useState } from 'react';

import { localStore, useLocalStore } from '@/services/local-store';
import { engine } from '@/services/sending';

import { createEntriesRead, type EntriesRead } from './read';

export { CHIPS, memberWord, type Chip, type MemberWord, type Word } from './member-word';
export type { EntriesPage, EntriesRead, Entry } from './read';

/** The households of who is signed in. Null at a closed gate, and where nobody is. */
export function ownEntries(): EntriesRead | null {
  const records = localStore.records();
  return records === null ? null : createEntriesRead(records, localStore);
}

/** What a page has read of them. */
export type Read<What> =
  | { readonly state: 'loading' }
  | { readonly state: 'error' }
  | { readonly state: 'ready'; readonly read: What };
const LOADING = { state: 'loading' } as const;

/**
 * What a page shows of the member's households, read by the phone itself, and again whenever one is
 * saved, changed or sent, and after each run. `look` stands outside the page, so that it is always
 * the same one.
 */
export function useEntries<What>(
  look: (entries: EntriesRead) => Promise<What>,
): Read<What> & { readonly readAgain: () => void } {
  // Another member has other households: the store is asked for at each change of the gate.
  useLocalStore();
  const records = localStore.records();
  const [now, setNow] = useState<{ of: typeof records; read: Read<What> }>({
    of: records,
    read: LOADING,
  });
  const readAgain = useCallback(() => {
    const entries = ownEntries();
    const become = (read: Read<What>) => {
      // Someone else may have signed in meanwhile. Their own households are on their way.
      if (localStore.records() === records) setNow({ of: records, read });
    };
    if (entries === null) become({ state: 'error' });
    else {
      look(entries).then(
        (read) => become({ state: 'ready', read }),
        () => become({ state: 'error' }),
      );
    }
  }, [records, look]);

  useEffect(readAgain, [readAgain]);
  // The store tells of its own file only. Others are sent from too: those that were set aside
  // (PA-47), those of other members, and the one that was open before a new sign-in.
  useEffect(
    () =>
      engine.subscribe((event) => {
        if (event?.kind === 'run_finished') readAgain();
      }),
    [readAgain],
  );
  useEffect(
    () =>
      records?.subscribe((what) => {
        if (what === 'records') readAgain();
      }),
    [readAgain, records],
  );

  // Nor does what was read for the member before stand there until then.
  return { ...(now.of === records ? now.read : LOADING), readAgain };
}
