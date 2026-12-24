import type { Client } from '@/network/client';
import { ServerError } from '@/network/errors';
import { dayInIndia } from '@/services/form-engine';
import type { RecordStore } from '@/services/record-store/store';
import type { OnlineCheck } from '@/services/record-store/types';
import type { Clock, Random } from '@/storage/ports';

/** Nobody waits longer than this for the server's answer. What comes later is not used. */
export const LONGEST_WAIT_MS = 3000;

/**
 * Whether a family with this mobile number is counted already, as the server knows it. Null for
 * any failure: the member is told nothing of one, and the form goes on.
 */
export type AskOnline = (mobile: string) => Promise<OnlineCheck | null>;

export interface OnlineCheckParts {
  readonly server: Pick<Client, 'send'>;
  /** True only when the phone knows that it has no network. */
  readonly isOffline: () => Promise<boolean>;
  /** What is open on this phone. The app's local store is one. */
  readonly open: {
    readonly records: () => Pick<
      RecordStore,
      'memberId' | 'onlineStopDay' | 'stopOnlineChecks'
    > | null;
  };
  readonly clock: Clock;
  readonly random: Pick<Random, 'uuid'>;
}

/** One question. Its ID tells the server that it is the same one, which is then counted once. */
interface Question {
  readonly checkId: string;
  readonly memberId: string;
  readonly mobile: string;
  readonly day: string;
}

/** The number stands in the body alone: never in the address, which is logged, nor in an error. */
export function createOnlineCheck(parts: OnlineCheckParts): AskOnline {
  const { server, isOffline, open, clock, random } = parts;
  /** The one that may have reached the server without an answer: it is asked again as itself. */
  let unanswered: Question | null = null;

  function questionAbout(mobile: string, memberId: string, day: string): Question {
    const last = unanswered;
    const isSame = last?.mobile === mobile && last.memberId === memberId && last.day === day;
    return isSame ? last : { checkId: random.uuid(), memberId, mobile, day };
  }

  async function ask(mobile: string): Promise<OnlineCheck | null> {
    const records = open.records();
    if (records === null || (await isOffline())) return null;
    const day = dayInIndia(clock.now());
    if ((await records.onlineStopDay()) === day) return null;
    const question = questionAbout(mobile, records.memberId, day);
    unanswered = question;
    const { checkId } = question;
    // Where that cannot be written down, the next question is refused, and nobody hears of it.
    const noMoreToday = () => records.stopOnlineChecks(day).catch(() => undefined);
    try {
      const said = await server.send('post', '/v1/households/already-counted', {
        as: { member: records.memberId },
        repeatKey: checkId,
        body: { check_id: checkId, mobile },
      });
      unanswered = null;
      if (said.checks_left === 0) await noMoreToday();
      if (!said.counted) return { mobile, counted: false, taluk: null, date: null, day };
      const { taluk_id: id, taluk_name_kn: kn, taluk_name_en: en, date } = said;
      const names = kn === null || en === null ? null : { kn, en };
      return { mobile, counted: true, taluk: { id, names }, date, day };
    } catch (error) {
      if (!(error instanceof ServerError)) return null;
      // It has answered, so the next one is another question. A server in trouble has not.
      if (error.status < 500) unanswered = null;
      if (error.code === 'limit_reached') await noMoreToday();
      return null;
    }
  }

  return async (mobile) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tooLate = new Promise<null>((give) => {
      timer = setTimeout(() => give(null), LONGEST_WAIT_MS);
    });
    try {
      return await Promise.race([ask(mobile).catch(() => null), tooLate]);
    } finally {
      clearTimeout(timer);
    }
  };
}
