/** @jest-environment node */
import { firstStop, GATES } from './gates';

describe('the start-up gates', () => {
  it('stand in their fixed order, with no app lock', () => {
    expect(Object.keys(GATES)).toEqual([
      'encryption',
      'signedIn',
      'onboardingDone',
      'updateNotice',
    ]);
  });

  it.each(['checking', 'no_cipher', 'no_answer', 'set_aside', 'newer'] as const)(
    'stop everyone at the first gate while it says %s',
    (protection) => {
      expect(firstStop({ protection, memberId: null })).toBe('encryption');
      expect(firstStop({ protection, memberId: 'anna' })).toBe('encryption');
    },
  );

  it('stop a phone with no member at Welcome', () => {
    expect(firstStop({ protection: 'open', memberId: null })).toBe('welcome');
  });

  it('let a member pass, whatever became of the session', () => {
    expect(firstStop({ protection: 'open', memberId: 'anna' })).toBeNull();
  });
});
