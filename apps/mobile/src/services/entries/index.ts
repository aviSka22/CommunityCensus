import { useCallback, useEffect, useState } from 'react';

import { localStore, useLocalStore } from '@/services/local-store';
import type { RecordStore } from '@/services/record-store/store';

/** How many households are on this phone and not yet at the server. S18 adds the other counts. */
export type Waiting =
  | { readonly state: 'loading' }
  | { readonly state: 'error' }
  | { readonly state: 'ready'; readonly count: number };

async function count(records: RecordStore | null): Promise<Waiting> {
  try {
    if (records === null) return { state: 'error' };
    return { state: 'ready', count: await records.countWaiting() };
  } catch {
    return { state: 'error' };
  }
}

/** Counted by the phone itself, and again whenever a household is saved. */
export function useWaiting(): Waiting & { readonly readAgain: () => void } {
  // Another member has other households: the store is asked for at each change of the gate.
  useLocalStore();
  const records = localStore.records();
  const [waiting, setWaiting] = useState<Waiting>({ state: 'loading' });
  const read = useCallback(() => void count(records).then(setWaiting), [records]);

  useEffect(() => {
    read();
    return records?.subscribe((what) => {
      if (what === 'records') read();
    });
  }, [read, records]);

  return { ...waiting, readAgain: read };
}
