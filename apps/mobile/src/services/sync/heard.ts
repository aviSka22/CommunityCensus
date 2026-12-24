import { readStatus, writeStatus } from '@/services/record-store/phone-status';

import type { AnswerPart } from './answer-part';

/**
 * When the server was heard, by its clock and by that of the phone, and what it says of this app. Of
 * what was not told, the last word stays.
 */
export const applyHeard: AnswerPart = async (transaction, { answer, now }) => {
  const write = (key: string, value: string) => writeStatus(transaction, key, value);
  const { server_time: serverTime, min_collect_build: build, min_collect_now: isNow } = answer;
  await write('last_contact_at', now);
  // The server writes every time in one form and length, so the later one is the greater text.
  if (serverTime > ((await readStatus(transaction, 'server_time')) ?? '')) {
    await write('server_time', serverTime);
    await write('server_time_at_phone', now);
  }
  if (typeof build === 'number') await write('min_collect_build', String(build));
  if (typeof isNow === 'boolean') await write('min_collect_now', String(isNow));
  // The server keeps a report with a higher number. A later one of this phone has to be above it.
  const counted = Number((await readStatus(transaction, 'report_counter')) || 0);
  if (answer.report_counter > counted) await write('report_counter', String(answer.report_counter));
};
