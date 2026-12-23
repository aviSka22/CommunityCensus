import type { SyncStatus } from '@/services/sync/events';

import type { Progress } from './progress';
import { whyNotSent, type WhyNotSent } from './why';

type Paused = SyncStatus['paused'];
const after = (stopped: Progress['stopped']): Progress => ({ isSending: false, stopped });
const waits = (paused: Paused, sessionOver: string | null = null) => ({ paused, sessionOver });

describe('why families stay on the phone', () => {
  it.each<[Progress['stopped'], Paused, WhyNotSent | null]>([
    [null, null, null],
    ['failed', null, 'failed'],
    ['sign_in_needed', null, 'sign_in'],
    [null, 'sign_in', 'sign_in'],
    ['certificate_date', null, 'check_date'],
    [null, 'certificate_date', 'check_date'],
    ['failed', 'server_busy', 'busy'],
    [null, 'server_busy', 'busy'],
    ['failed', 'no_network', 'no_answer'],
    // What the member can do goes before what they can only wait for.
    ['sign_in_needed', 'server_busy', 'sign_in'],
  ])('%s and %s give %s', (stopped, paused, why) => {
    expect(whyNotSent(after(stopped), waits(paused), false)).toBe(why);
  });

  it('is left to the strip without a network, but for what the member can do meanwhile', () => {
    expect(whyNotSent(after('failed'), waits(null), true)).toBeNull();
    expect(whyNotSent(after('failed'), waits('no_network'), true)).toBeNull();
    expect(whyNotSent(after(null), waits('server_busy'), true)).toBeNull();
    expect(whyNotSent(after('sign_in_needed'), waits(null), true)).toBe('sign_in');
    expect(whyNotSent(after('certificate_date'), waits(null), true)).toBe('check_date');
    expect(whyNotSent(after(null), waits('certificate_date'), true)).toBe('check_date');
  });

  it('is no news while the next run goes on', () => {
    const sending = (stopped: Progress['stopped']) => ({ isSending: true, stopped });
    expect(whyNotSent(sending('failed'), waits(null), false)).toBeNull();
    expect(whyNotSent(sending(null), waits('server_busy'), false)).toBeNull();
    expect(whyNotSent(sending(null), waits('no_network'), false)).toBeNull();
    // Right after a new sign-in the last run is still that of before it.
    expect(whyNotSent(sending('sign_in_needed'), waits(null), false)).toBeNull();
  });

  it('stays through every run where the member has to do something', () => {
    // The families go all the same, on the credential, and are held until the member signs in.
    for (const word of ['session_expired', 'sign_in_required', 'no_session']) {
      const progress: Progress = { isSending: true, stopped: 'sign_in_needed' };
      expect(whyNotSent(progress, waits(null, word), false)).toBe('sign_in');
      expect(whyNotSent(after(null), waits('no_network', word), true)).toBe('sign_in');
    }
    const trying: Progress = { isSending: true, stopped: 'certificate_date' };
    expect(whyNotSent(trying, waits('certificate_date'), false)).toBe('check_date');
  });

  it('is no sign-in where that would help nothing', () => {
    for (const word of ['member_switched_off', 'frozen', 'phone_replaced', 'phone_lost']) {
      expect(whyNotSent(after(null), waits(null, word), false)).toBeNull();
    }
  });
});
