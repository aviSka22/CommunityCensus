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

  it('stop a phone with no member at Welcome', () => {
    expect(firstStop({ memberId: null })).toBe('welcome');
  });

  it('let a member pass, whatever became of the session', () => {
    expect(firstStop({ memberId: 'anna' })).toBeNull();
  });
});
