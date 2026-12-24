import type { Engine } from '@/services/sync/engine';

export interface OnOpenParts {
  /** The households of who is signed in, another object at every opening of their file. */
  readonly records: () => object | null;
  readonly engine: Pick<Engine, 'subscribe' | 'status'>;
  /** Somebody has the app before them. In the background only households are sent (PA-33). */
  readonly isInFront: () => boolean;
  /** One after the other, in this order. None of them ever fails. */
  readonly fetches: readonly (() => Promise<unknown>)[];
}

/**
 * Asks the server once for what has changed in the form and the lists, each time that a member's
 * file is opened: when the app starts and at a sign-in. The first run of the engine comes before
 * it, however it ends, so that households are sent before anything is asked for (PA-33).
 */
export function startOnOpen({ records, engine, isInFront, fetches }: OnOpenParts): () => void {
  /** The opening for which it was asked last. */
  let asked: object | null = null;

  async function askAll(): Promise<void> {
    for (const ask of fetches) await ask();
  }

  return engine.subscribe((event) => {
    // Where another run follows at once, as after a change of the member, that one comes first too.
    if (event?.kind !== 'run_finished' || engine.status().isRunning || !isInFront()) return;
    const open = records();
    if (open === null || open === asked) return;
    asked = open;
    void askAll();
  });
}
