import type { Run } from '@/services/sync/sender';

import { progressOf } from './progress';

const last = (ending: Run['ending'], received = 0, held = 0): Run => ({
  ...{ memberId: 'anna', ending, received, held },
  ...{ failedChecks: 0, stayed: 0 },
});

describe('how the sending goes', () => {
  it.each<[Run | null, ReturnType<typeof progressOf>['stopped']]>([
    [null, null],
    [last('all_sent'), null],
    [last('all_sent', 3), null],
    [last('some_left', 19), null],
    [last('some_left', 0, 1), null],
    // The server answered, and yet everything is still here.
    [last('some_left'), 'failed'],
    [last('failed'), 'failed'],
    [last('failed', 20), 'failed'],
    [last('sign_in_needed', 20), 'sign_in_needed'],
    [last('certificate_date'), 'certificate_date'],
  ])('after %j stopped for %s', (run, stopped) => {
    expect(progressOf({ sendingFor: null, last: run }, 'anna', null)).toEqual({
      isSending: false,
      stopped,
    });
  });

  it.each<[string, ReturnType<typeof progressOf>['stopped']]>([
    ['session_expired', 'sign_in_needed'],
    ['sign_in_required', 'sign_in_needed'],
    ['no_session', 'sign_in_needed'],
    // Nothing that this member can do by signing in. The banners of S26 have the words for it.
    ['member_switched_off', null],
    ['frozen', null],
    ['phone_replaced', null],
    ['phone_lost', null],
  ])('all are sent on the credential after %s: stopped for %s', (word, stopped) => {
    const state = { sendingFor: null, last: last('all_sent', 0, 3) };
    expect(progressOf(state, 'anna', word).stopped).toBe(stopped);
    expect(progressOf(state, null, word).stopped).toBeNull();
  });

  it('is told of the member who is signed in, and of nobody else', () => {
    const state = { sendingFor: 'anna', last: last('failed') };
    expect(progressOf(state, 'anna', null)).toEqual({ isSending: true, stopped: 'failed' });
    for (const other of ['bina', null]) {
      expect(progressOf(state, other, null)).toEqual({ isSending: false, stopped: null });
    }
    expect(progressOf({ sendingFor: null, last: null }, null, null).isSending).toBe(false);
  });
});
