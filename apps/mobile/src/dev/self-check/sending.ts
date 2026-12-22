import { localStore } from '@/services/local-store';
import { lastRun, sending, type Run } from '@/services/sending';

import type { Action, Section, StillThere } from './sections';

/** So long between two looks at a run that was under way already. */
const LOOK_MS = 200;
const pause = () => new Promise((goOn) => setTimeout(goOn, LOOK_MS));

/**
 * Null once the screen is left. A run that is under way takes with it whatever waits now, so its
 * end answers the press as well as a run of its own would.
 */
async function sendNow(memberId: string, isStillThere: StillThere): Promise<Run | null> {
  const before = lastRun();
  let run = await sending.syncNow();
  while (run === null && isStillThere()) {
    await pause();
    const last = lastRun();
    run = last !== before && last?.memberId === memberId ? last : null;
  }
  return run;
}

const sendAndReport: Action = {
  id: 'send',
  words: 'self_check.send',

  async run(isStillThere) {
    const memberId = localStore.records()?.memberId;
    if (memberId === undefined) {
      return [{ id: 'ending', words: 'self_check.ending', value: 'nobody_signed_in', ok: false }];
    }
    const run = await sendNow(memberId, isStillThere);
    if (run === null) return [];
    const { received, held, failedChecks, ending } = run;
    return [
      { id: 'received', words: 'self_check.received', value: `${received}`, ok: null },
      { id: 'held', words: 'self_check.held', value: `${held}`, ok: null },
      {
        id: 'failed-checks',
        words: 'self_check.failed_checks',
        value: `${failedChecks}`,
        ok: failedChecks === 0,
      },
      { id: 'ending', words: 'self_check.ending', value: ending, ok: ending === 'all_sent' },
    ];
  },
};

/** What the server said to the households that waited when the button was pressed. */
export const sendingSection: Section = {
  id: 'sending',
  title: 'self_check.sending',
  lines: () => Promise.resolve([]),
  actions: [sendAndReport],
};
