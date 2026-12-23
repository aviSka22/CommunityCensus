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
      for (const memberId of [null, 'anna']) {
        expect(firstStop({ protection, memberId, updateNotice: 'due' })).toBe('encryption');
      }
    },
  );

  it('stop a phone with no member at Welcome', () => {
    expect(firstStop({ protection: 'open', memberId: null, updateNotice: 'due' })).toBe('welcome');
  });

  it.each([
    ['looking', 'looking'],
    ['due', 'update'],
    ['passed', null],
  ] as const)('stop a member last at the update notice: %s', (updateNotice, stop) => {
    expect(firstStop({ protection: 'open', memberId: 'anna', updateNotice })).toBe(stop);
  });
});
