/** @jest-environment node */
import { setLanguage, translate } from '@/i18n';
import { NoAnswer, NoSignIn, ServerError } from '@/network/errors';

import { problemOf, waitWords } from './problem';

const refused = (code: string, more: object = {}) =>
  new ServerError(422, { code, message: { kn: 'ಸರ್ವರ್ ವಾಕ್ಯ.', en: 'A sentence.' }, ...more });
const said = (error: unknown, language: 'kn' | 'en' = 'en') =>
  translate(language, problemOf(error).words);

describe('a problem in words', () => {
  it('has words of its own for each refusal of a confirmation (S19)', () => {
    const codes = ['required', 'invalid', 'expired', 'replayed', 'not_registered'];
    const all = [...codes, 'reregister_refused'].map((code) => said(refused(`step_up_${code}`)));
    expect(new Set([...all, said(refused('bad_secret'))]).size).toBe(7);
    expect([...all, said(refused('bad_secret'))]).not.toContain('A sentence.');
    const tooMany = refused('too_many_challenges', { retry_after_seconds: 600 });
    expect(said(tooMany)).toBe(
      'You were asked to confirm too many times. Try again in 10 minutes.',
    );
  });

  it('counts the tries that are left', () => {
    expect(said(refused('code_wrong', { params: { tries_left: 4 } }))).toBe(
      'This code is not right. You can try 4 more times.',
    );
    expect(said(refused('code_wrong', { params: { tries_left: 1 } }))).toBe(
      'This code is not right. You can try 1 more time.',
    );
    expect(said(refused('code_wrong', { params: { tries_left: 0 } }))).toMatch(/five times/);
  });

  it('says how long to wait, in the language of the member', () => {
    const limit = refused('otp_number_limit', { retry_after_seconds: 540 });
    expect(said(limit)).toBe('Too many codes were sent to this number. Try again in 9 minutes.');
    expect(said(limit, 'kn')).toBe('ಈ ಸಂಖ್ಯೆಗೆ ಹಲವು ಕೋಡ್‌ಗಳನ್ನು ಕಳುಹಿಸಲಾಗಿದೆ. 9 ನಿಮಿಷಗಳ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.');
  });

  it.each([
    [0, '1 second'],
    [1, '1 second'],
    [60, '60 seconds'],
    [61, '2 minutes'],
    [90 * 60, '90 minutes'],
    [90 * 60 + 1, '2 hours'],
    [24 * 3600, '24 hours'],
  ])('%i seconds are %s: never too early', (seconds, words) =>
    expect(translate('en', waitWords(seconds))).toBe(words),
  );

  it('shows the sentence of the server for a code that this app does not know', () => {
    setLanguage('kn');
    expect(problemOf(refused('something_new'))).toEqual({
      code: 'something_new',
      words: { text: 'ಸರ್ವರ್ ವಾಕ್ಯ.' },
    });
    setLanguage('en');
    expect(said(refused('something_new'))).toBe('A sentence.');
    // A limit that does not say how long cannot be worded here either.
    expect(said(refused('otp_wait'))).toBe('A sentence.');
  });

  it('tells no answer from a fault of the phone', () => {
    expect(problemOf(new NoAnswer('too_slow')).code).toBe('no_answer');
    expect(problemOf(new Error('locked')).code).toBe('phone');
  });

  it('asks for a sign-in alike where the server wants one and where the phone holds none', () => {
    expect(problemOf(new NoSignIn())).toEqual(problemOf(refused('sign_in_required')));
  });
});
