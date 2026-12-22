import { useRef, useState } from 'react';

import type { Words } from '@/i18n';
import { useOffline } from '@/services/network-state';
import { problemOf, type Problem } from '@/services/problem';

/**
 * The acts of a screen that ask the server, one at a time and each once, however often its button
 * is pressed. With no network nothing is asked.
 */
export function useAttempt<Act extends string>() {
  const offline = useOffline();
  const isRunning = useRef(false);
  const [doing, setDoing] = useState<Act | null>(null);
  const [error, setError] = useState<Words>();

  /** The problem, whose words then stand in `error`; null when there was none. */
  async function attempt(act: Act, run: () => Promise<void>): Promise<Problem | null> {
    if (isRunning.current) return null;
    if (offline) {
      setError('error.no_network');
      return { code: 'no_network', words: 'error.no_network' };
    }
    isRunning.current = true;
    setDoing(act);
    setError(undefined);
    try {
      await run();
      return null;
    } catch (failed) {
      const problem = problemOf(failed);
      setError(problem.words);
      return problem;
    } finally {
      isRunning.current = false;
      setDoing(null);
    }
  }
  return { attempt, doing, error, setError, offline };
}
