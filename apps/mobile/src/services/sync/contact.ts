import type { Ending } from '@/services/record-store/sending';

import type { Engine } from './engine';

/** After any other ending the server is out of reach, or asks for a sign-in first. */
const REACHED: readonly Ending[] = ['all_sent', 'some_left'];

/**
 * Calls back after each run of the engine in which nothing speaks against asking the server.
 * Whoever has something small to ask of it waits for this: households always go first (PA-33).
 */
export const onContact = (engine: Pick<Engine, 'subscribe'>, act: () => void): (() => void) =>
  engine.subscribe((event) => {
    if (event?.kind === 'run_finished' && REACHED.includes(event.result)) act();
  });
