import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { tellDriver } from '../to-driver';

import { SECTIONS, type Action, type Line } from './sections';

/** By the ID of a section, or of an action. */
type Found = Readonly<Record<string, readonly Line[]>>;

/** The answer of one section, on the screen and in the phone's log, where the emulator jobs read it. */
async function answerOf(section: string, ask: () => Promise<readonly Line[]>) {
  let lines: readonly Line[];
  try {
    lines = await ask();
  } catch {
    // What an error says could hold anything, so it is not repeated.
    lines = [{ id: 'unread', words: 'self_check.unread', value: 'error', ok: false }];
  }
  for (const { id, value } of lines) tellDriver(`check ${section}-${id} ${value}`);
  return lines;
}

export interface Opening {
  /** Another object for each time that the screen is opened. */
  readonly opening?: object;
  /** The ID of an action that is done once for this opening, after everything was read. */
  readonly asked?: string;
}

/** Reads every section, one after the other, whenever the screen is opened or comes back into sight. */
export function useSections({ opening, asked }: Opening) {
  const [found, setFound] = useState<Found>({});
  const [reports, setReports] = useState<Found>({});
  const [running, setRunning] = useState<string | null>(null);
  /** Counts what was begun. Whatever is not the newest any more stops, and tells nothing. */
  const newest = useRef(0);
  const begin = useCallback(() => {
    const mine = (newest.current += 1);
    return () => newest.current === mine;
  }, []);

  /** Says whether it came to the end. */
  const read = useCallback(async (): Promise<boolean> => {
    const isStillThere = begin();
    for (const { id, lines } of SECTIONS) {
      const answer = await answerOf(id, () => lines(isStillThere));
      if (!isStillThere()) return false;
      setFound((all) => ({ ...all, [id]: answer }));
    }
    return true;
  }, [begin]);

  const run = useCallback(
    async (section: string, action: Action): Promise<void> => {
      const isStillThere = begin();
      setRunning(action.id);
      setReports((all) => ({ ...all, [action.id]: [] }));
      const report = await answerOf(section, () => action.run(isStillThere));
      setReports((all) => ({ ...all, [action.id]: report }));
      setRunning(null);
      // What it did shows in the other sections too.
      if (isStillThere()) await read();
    },
    [begin, read],
  );

  const answered = useRef<object>(undefined);
  useFocusEffect(
    useCallback(() => {
      void read().then((isWhole) => {
        if (!isWhole || asked === undefined || answered.current === opening) return;
        answered.current = opening;
        for (const { id, actions = [] } of SECTIONS) {
          const action = actions.find((one) => one.id === asked);
          if (action !== undefined) void run(id, action);
        }
      });
      return () => void begin();
    }, [asked, begin, opening, read, run]),
  );

  // One that is not read yet would push down what stands below it, so nothing does until then.
  const unread = SECTIONS.findIndex(({ id }) => found[id] === undefined);
  const shown = unread === -1 ? SECTIONS : SECTIONS.slice(0, unread);
  return { shown, found, reports, running, run };
}
