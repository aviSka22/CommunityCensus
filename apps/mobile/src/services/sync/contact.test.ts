/** @jest-environment node */
import type { Ending } from '@/services/record-store/sending';

import { onContact } from './contact';
import type { SyncEvent } from './events';

describe('the next contact', () => {
  const counts = { received: 0, held: 0, failedChecks: 0, stayed: 0 };
  const over = (result: Ending): SyncEvent => ({ kind: 'run_finished', result, counts });

  function follow() {
    const listeners = new Set<(event: SyncEvent | null) => void>();
    const heard = jest.fn();
    const subscribe = (listener: (event: SyncEvent | null) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    };
    const stop = onContact({ subscribe }, heard);
    const tell = (event: SyncEvent | null) => listeners.forEach((listener) => listener(event));
    return { heard, stop, tell };
  }

  it('is each run that is over, also one that had nothing to send', () => {
    const { heard, stop, tell } = follow();
    tell({ kind: 'run_started', trigger: 'opened' });
    tell({ kind: 'record_changed', recordIds: ['r1'] });
    tell(null);
    expect(heard).not.toHaveBeenCalled();
    tell(over('all_sent'));
    tell(over('some_left'));
    expect(heard).toHaveBeenCalledTimes(2);
    stop();
    tell(over('all_sent'));
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it('is no run after which the server cannot be asked', () => {
    const { heard, tell } = follow();
    for (const result of ['failed', 'sign_in_needed', 'certificate_date'] as const) {
      tell(over(result));
    }
    expect(heard).not.toHaveBeenCalled();
  });
});
