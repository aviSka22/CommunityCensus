/** @jest-environment node */
import { BINA } from '@/services/record-store/testing';
import type { MemberHere } from '@/storage/device-index';

import type { CheckinFile } from './answer-part';
import { createCheckin } from './checkin';
import { answerWith, FACTS, newId, NOTHING_NEW, openToCheckIn } from './checkin-testing';
import type { OtherFile } from './other-members';
import type { CheckinReport, Way } from './transport';

const file = (fileNo: number, isKept: boolean): OtherFile => ({
  ...{ memberId: BINA, fileNo, isKept, waiting: 0 },
});

/** One check-in on a phone with these files, of which some open. Says what went to the server. */
async function checkInOn(
  files: readonly { readonly file: OtherFile; readonly opens: CheckinFile | null }[],
) {
  const asked: { readonly on: Way; readonly report: CheckinReport }[] = [];
  const here = new Map<string, MemberHere>();
  const of = (memberId: string): MemberHere =>
    here.get(memberId) ?? { files: [], refReservedTo: null, restartAsked: false };
  const checkin = createCheckin({
    transport: {
      checkIn: (_memberId, on, report) => {
        asked.push({ on, report });
        return Promise.resolve(answerWith());
      },
    },
    ...{ keys: new Map(), reference: NOTHING_NEW, facts: () => Promise.resolve(FACTS), newId },
    now: () => new Date('2027-03-08T06:12:50Z'),
    open: {
      others: {
        list: () => files.map((one) => one.file),
        open: (wanted) => {
          const opens = files.find((one) => one.file === wanted)?.opens ?? null;
          const close = () => Promise.resolve();
          return Promise.resolve(opens && ({ checkin: opens, close } as never));
        },
      },
      beside: {
        of,
        change: (memberId, change) =>
          Promise.resolve(void here.set(memberId, change(of(memberId)))),
      },
    },
  });
  const signal = new AbortController().signal;
  await checkin({ own: null, moment: 'sync_now', signal, onLost: () => undefined });
  return asked;
}

it('is for every file of a member that opens, also where the one before it does not', async () => {
  const kept = await openToCheckIn(undefined, { memberId: BINA });
  const files = [
    { file: file(2, false), opens: null },
    { file: file(1, true), opens: kept.file },
  ];
  expect(await checkInOn(files)).toMatchObject([{ on: 'credential', report: { file_no: 1 } }]);
  expect(await kept.status()).toMatchObject({ server_time: answerWith().server_time });
});
