import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';

import { lockClock, phoneLock } from './platform';

jest.mock('expo-device', () => ({ getUptimeAsync: () => Promise.resolve(90_061_000) }));
const mockSinceStart = jest.fn<number | null, []>();
jest.mock('../../../modules/process-start', () => ({
  sinceProcessStart: () => mockSinceStart(),
}));
// Only what is named here may be called.
jest.mock('expo-local-authentication', () => ({
  SecurityLevel: { NONE: 0, SECRET: 1, BIOMETRIC_WEAK: 2, BIOMETRIC_STRONG: 3 },
  authenticateAsync: jest.fn(),
  cancelAuthenticate: jest.fn(() => Promise.resolve()),
  getEnrolledLevelAsync: jest.fn(),
}));
const level = jest.mocked(LocalAuthentication.getEnrolledLevelAsync);
const authenticate = jest.mocked(LocalAuthentication.authenticateAsync);
const cancel = jest.mocked(LocalAuthentication.cancelAuthenticate);
const QUESTION = { words: 'ಲಾಕ್ ತೆರೆಯಿರಿ', cancel: 'ಬೇಡ' };

beforeEach(() => jest.clearAllMocks());
afterEach(() => jest.restoreAllMocks());

it.each([
  [0, false],
  [1, true],
  [2, true],
  [3, true],
])('a phone at level %s has a lock of its own: %s', async (enrolled, isSet) => {
  level.mockResolvedValue(enrolled);
  expect(await phoneLock.isSet()).toBe(isSet);
});

it('is not taken for one without a lock where it does not say', async () => {
  level.mockRejectedValue(new Error('synthetic'));
  await expect(phoneLock.isSet()).rejects.toThrow('synthetic');
});

it('asks for whichever the phone takes, in the words of the member', async () => {
  authenticate.mockResolvedValue({ success: true });
  expect(await phoneLock.ask(QUESTION)).toBe('right');
  // Nothing here leaves out the screen lock, which opens where a finger is wet or a sensor broken.
  expect(authenticate).toHaveBeenCalledWith({
    promptMessage: QUESTION.words,
    cancelLabel: QUESTION.cancel,
  });
});

it.each([
  ['user_cancel', 'left'],
  ['system_cancel', 'left'],
  ['app_cancel', 'left'],
  ['timeout', 'left'],
  ['user_fallback', 'left'],
  ['lockout', 'failed'],
  ['not_enrolled', 'failed'],
  ['passcode_not_set', 'failed'],
  ['not_available', 'failed'],
  ['authentication_failed', 'failed'],
  // As an iPhone writes them: with its own words behind.
  ['unknown: -1004, User interaction is required.', 'failed'],
])('takes %s for %s', async (error, answer) => {
  authenticate.mockResolvedValue({
    success: false,
    error: error as LocalAuthentication.LocalAuthenticationError,
  });
  expect(await phoneLock.ask(QUESTION)).toBe(answer);
});

it.each([
  ['android', 1],
  ['ios', 0],
] as const)('on %s it first ends a question that was lost: %s', async (os, times) => {
  jest.replaceProperty(Platform, 'OS', os);
  authenticate.mockResolvedValue({ success: true });
  await phoneLock.ask(QUESTION);
  expect(cancel).toHaveBeenCalledTimes(times);
});

it('knows for how long the phone has been on', async () => {
  expect(await lockClock.sinceBoot()).toBe(90_061_000);
  expect(lockClock.elapsed()).toBeGreaterThan(0);
});

// The time of the engine stands still while an Android phone sleeps. Whoever then sets the clock of
// the phone back would find the places open, long after their quarter of an hour.
it('counts the hours in which an Android phone slept', () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.spyOn(performance, 'now').mockReturnValue(1000);
  mockSinceStart.mockReturnValue(5000);
  const before = lockClock.elapsed();
  mockSinceStart.mockReturnValue(3_605_000);
  expect(lockClock.elapsed() - before).toBe(3_600_000);
});

it.each([
  ['android', null],
  ['ios', 7],
] as const)('takes the time of the engine on %s where the phone says %s', (os, said) => {
  jest.replaceProperty(Platform, 'OS', os);
  jest.spyOn(performance, 'now').mockReturnValue(1000);
  mockSinceStart.mockReturnValue(said);
  expect(lockClock.elapsed()).toBe(1000);
});
