import { currentLanguage, type TextKey, type Words } from '@/i18n';
import { NoAnswer, NoSignIn, ServerError } from '@/network/errors';

/** What went wrong, for a screen: what to do about it, and the words to show. */
export interface Problem {
  /** The server's code, or `no_answer`, or `phone` for a failure of the phone itself. */
  readonly code: string;
  readonly words: Words;
}

/** The codes that the app words by itself. Any other brings a sentence of the server's (PA-26). */
const PLAIN = [
  'bad_secret',
  'code_exhausted',
  'code_expired',
  'code_used',
  'frozen',
  'member_switched_off',
  'not_invited',
  'phone_lost',
  'phone_replaced',
  'session_expired',
  'sign_in_required',
  'step_up_expired',
  'step_up_invalid',
  'step_up_not_registered',
  'step_up_replayed',
  'step_up_required',
  'step_up_reregister_refused',
  'try_later',
] as const;
const WITH_WAIT = [
  'otp_address_limit',
  'otp_number_limit',
  'otp_phone_limit',
  'otp_wait',
  'too_many_challenges',
] as const;

const isOneOf = <T extends string>(codes: readonly T[], code: string): code is T =>
  (codes as readonly string[]).includes(code);

/** A length of time in the largest unit that fits, rounded up: nobody is asked back too early. */
export function waitWords(seconds: number): Exclude<Words, string> {
  const in_ = (unit: number) => Math.max(1, Math.ceil(seconds / unit));
  if (seconds <= 60) return { key: 'wait.seconds', count: in_(1) };
  if (seconds <= 90 * 60) return { key: 'wait.minutes', count: in_(60) };
  return { key: 'wait.hours', count: in_(3600) };
}

function wordsOf({ code, params, retryAfterSeconds, fallback }: ServerError): Words {
  if (code === 'code_wrong') {
    const left = params['tries_left'] ?? 0;
    return left > 0 ? { key: 'error.code_wrong', count: left } : 'error.code_exhausted';
  }
  if (isOneOf(PLAIN, code)) return `error.${code}` satisfies TextKey;
  if (isOneOf(WITH_WAIT, code) && retryAfterSeconds !== undefined) {
    return { key: `error.${code}`, values: { wait: waitWords(retryAfterSeconds) } };
  }
  return { text: fallback[currentLanguage()] };
}

/** Whatever an act of a service failed with. */
export function problemOf(error: unknown): Problem {
  if (error instanceof ServerError) return { code: error.code, words: wordsOf(error) };
  if (error instanceof NoAnswer) return { code: 'no_answer', words: 'error.no_answer' };
  if (error instanceof NoSignIn) {
    return { code: 'sign_in_required', words: 'error.sign_in_required' };
  }
  return { code: 'phone', words: 'error.phone' };
}
