import { useCallback, useEffect, useState } from 'react';

import { localStore, useLocalStore } from '@/services/local-store';
import type { RecordStore } from '@/services/record-store/store';
import { engine, useSending } from '@/services/sending';

/** How many households the member has on this phone. S18 adds the other counts. */
export type Counted =
  | { readonly state: 'loading' }
  | { readonly state: 'error' }
  | {
      readonly state: 'ready';
      readonly all: number;
      /**
       * Those of them that are not yet at the server. They count also in a file that was set aside:
       * the member saved them, and nothing may call them sent.
       */
      readonly waiting: number;
      /** Those of them that the server has refused again and again (stage S16). */
      readonly stuck: number;
    };

async function count(records: RecordStore | null, kept: number): Promise<Counted> {
  try {
    if (records === null) return { state: 'error' };
    const { saved, received, held, secured, trimmed } = await records.countByState();
    const waiting = saved + kept;
    const all = waiting + received + held + secured + trimmed;
    return { state: 'ready', all, waiting, stuck: await records.countStuck() };
  } catch {
    return { state: 'error' };
  }
}

/** Counted by the phone itself, and again whenever a household is saved, and after each run. */
export function useCounted(): Counted & { readonly readAgain: () => void } {
  // Another member has other households: the store is asked for at each change of the gate.
  useLocalStore();
  const records = localStore.records();
  // A run that began before a new sign-in tells nobody who came after it. Its end is seen here.
  const { isSending } = useSending();
  const [counted, setCounted] = useState<Counted>({ state: 'loading' });
  const read = useCallback(
    () =>
      void count(records, localStore.keptWaiting()).then((now) => {
        // Someone else may have signed in meanwhile. Their own count is on its way.
        if (localStore.records() === records) setCounted(now);
      }),
    [records],
  );

  useEffect(read, [read, isSending]);
  // Of a file that was set aside nothing is told while it is sent from (PA-47).
  useEffect(
    () =>
      engine.subscribe((event) => {
        if (event?.kind === 'run_finished') read();
      }),
    [read],
  );
  useEffect(
    () =>
      records?.subscribe((what) => {
        if (what === 'records') read();
      }),
    [read, records],
  );

  return { ...counted, readAgain: read };
}
