import { randomUUID } from 'node:crypto';

import { ANNA, openStoreOn } from '@/services/record-store/testing';
import type { Changed } from '@/services/record-store/tools';
import { createTools } from '@/services/record-store/tools';
import type { Step } from '@/storage/migrations/runner';
import { STEPS } from '@/storage/migrations/steps';
import { PhoneFolder } from '@/storage/node/phone';

import type { CheckinAnswer } from './answer-part';
import { applyAnswer } from './checkin-answer';
import type { LedgerPlace } from './checkin-markers';
import type { PhoneFacts } from './checkin-report';
import type { PhoneEvent } from './events-out';
import type { TrustedKeys } from './keys';
import type { ReferenceRun } from './reference-run';
import { createSender } from './sender';
import { FakeServer, SignIns, type CheckinAsked, type Refusal } from './testing';
import type { CheckinReport } from './transport';

/** For the tests of the check-in: what the server says where nothing is new. */
export const answerWith = (more: Partial<CheckinAnswer> = {}): CheckinAnswer => ({
  server_time: '2027-03-08T06:12:49.120000Z',
  ledger_epoch: 1,
  report_counter: 1,
  events_ack: [],
  resend: [],
  ...more,
});

export type Status = NonNullable<CheckinAnswer['statuses']>[number];
/** The server's later word on one household, from this entry of the ledger. */
export const said = (record_id: string, status: string, ledger_no: number, reason?: string) =>
  ({ record_id, status, ledger_no, reason_code: reason ?? null }) as Status;

/**
 * The file of one member, open, with what the check-in works with beside its households. The server
 * is a new one, where it is not said that the phone has met it before.
 */
export async function openToCheckIn(
  phone = new PhoneFolder(),
  {
    memberId = ANNA,
    steps = STEPS,
    server = new FakeServer(),
  }: { memberId?: string; steps?: readonly Step[]; server?: FakeServer } = {},
) {
  const clock = { time: new Date('2027-03-08T06:12:50Z'), now: () => clock.time };
  const { index, member, store } = await openStoreOn(phone, memberId, steps, clock);
  const told: Changed[] = [];
  const file = createTools(member, clock, (what) => told.push(what));
  const who = new SignIns(server);
  who.signIn(memberId);
  const sender = createSender({
    ...{ recordsOf: () => store, transport: who.transport(), keys: server.keys },
  });
  return {
    ...{ phone, index, member, store, file, clock, told, server },
    /** What waits goes to the server, which holds it where the session is over (PA-34). */
    async send({ isSessionOver = false } = {}) {
      if (isSessionOver) server.refused.set(memberId, [401, 'session_expired']);
      else server.refused.clear();
      const run = await sender.runOnce(memberId);
      if (run?.ending !== 'all_sent') throw new Error(`It ended with ${run?.ending}.`);
    },
    /** Applies an answer, and says what it changed. */
    async hear(more: Partial<CheckinAnswer>, keys: TrustedKeys = new Map()) {
      const changed = new Set<string>();
      const answer = answerWith(more);
      await applyAnswer(file, { answer, keys, changed: (what) => changed.add(what) });
      return [...changed].sort();
    },
    status: async () =>
      Object.fromEntries(
        (
          await member.database.all<{ key: string; value: string }>('SELECT * FROM phone_status')
        ).map(({ key, value }) => [key, value]),
      ) as Readonly<Record<string, string>>,
  };
}

export const newId = (): string => randomUUID();

export const FACTS: PhoneFacts = {
  ...{ app_version: '0.1.0', app_build: 42, platform: 'android', os_version: '14' },
  ...{ model: 'Synthetic One', cipher_version: '4.6.1', rooted: false, free_space_mb: 2048 },
};

/** The form and the lists of a phone that never lacks anything. */
export const NOTHING_NEW: ReferenceRun = {
  formInUse: () => 1,
  placesVersion: () => Promise.resolve(3),
  beginAgain: () => undefined,
  fetchNew: () => Promise.resolve(),
};

/** What the server refuses a whole report for (`server/app/modules/sync/checkin/report.py`). */
function tooMuch(report: CheckinReport): readonly string[] {
  const { app_version, os_version, model, cipher_version, phone_time, counts } = report;
  const { kept_files, events, held_listed, declined, trim_due, file_no, markers } = report;
  const texts = [app_version, os_version, model, cipher_version, phone_time];
  const numbers = [report.app_build, report.schema_version, report.free_space_mb ?? 0];
  const lists = { kept_files, events, held_listed, declined, trim_due };
  const most = { kept_files: 100, events: 50, held_listed: 200, declined: 2000, trim_due: 500 };
  const files = [file_no, ...(kept_files ?? []).map((kept) => kept.file_no)];
  const isNumber = (one: unknown) => Number.isInteger(one) && (one as number) >= 0;
  return [
    ...texts.filter((one) => typeof one !== 'string' || one.length > 100 || one.includes('\0')),
    ...[...numbers, ...Object.values(counts)].filter((one) => !isNumber(one)).map(String),
    ...Object.entries(lists)
      .filter(([name, list]) => (list?.length ?? 0) > most[name as keyof typeof most])
      .map(([name]) => name),
    ...(new Set(files).size < files.length || files.some((one) => one < 1) ? ['file_no'] : []),
    ...(report.report_counter < 1 || markers.ledger_epoch < 1 || markers.status.epoch < 1
      ? ['below 1']
      : []),
  ];
}

/** What the server keeps of one file: the latest report, or of a kept one only what waits in it. */
export interface KeptReport {
  readonly memberId: string;
  readonly counter: number;
  readonly counts: Partial<CheckinReport['counts']>;
  readonly report: CheckinReport | null;
}

/**
 * The check-in route of S17, as far as a phone can tell. It keeps the latest report of each file
 * and each event once, and of everything else it says what comes after the markers of the phone.
 */
export class FakeCheckins {
  /** By the ID of a member's files on a phone and the number of the file. */
  readonly kept = new Map<string, KeptReport>();
  readonly events = new Map<string, PhoneEvent>();
  /** The later words on households, in the order of the ledger, and whose households they are. */
  readonly words: { readonly memberId: string; readonly said: Status }[] = [];
  /** What the phone sent and no server would take. */
  readonly refused: string[] = [];
  head: LedgerPlace = { epoch: 1, ledger_no: 5000 };
  time = '2027-03-08T06:12:49.120000Z';
  pageSize = 200;
  /** Laid over what it says, on the session alone where the server says it there alone. */
  more: (asked: CheckinAsked) => Partial<CheckinAnswer> = () => ({});

  /** Says something of a household from here on. */
  say(memberId: string, recordId: string, status: string, reason?: string): void {
    this.head = { ...this.head, ledger_no: this.head.ledger_no + 1 };
    this.words.push({ memberId, said: said(recordId, status, this.head.ledger_no, reason) });
  }

  readonly answer = (asked: CheckinAsked): CheckinAnswer | Refusal => {
    const { memberId, isOnSession, report } = asked;
    const problems = tooMuch(report);
    this.refused.push(...problems);
    if (problems.length > 0) return [422, 'invalid_request'];

    const { file_id: fileId, report_counter: counter } = report;
    const keep = (fileNo: number, counts: KeptReport['counts'], whole: CheckinReport | null) => {
      const before = this.kept.get(`${fileId} ${fileNo}`);
      if ((before?.counter ?? 0) >= counter) return before?.counter ?? 0;
      const kept = whole === null ? { ...before?.counts, ...counts } : counts;
      const of = { memberId, counter, counts: kept, report: whole ?? before?.report ?? null };
      this.kept.set(`${fileId} ${fileNo}`, of);
      return counter;
    };
    const stored = keep(report.file_no, report.counts, report);
    for (const { file_no: fileNo, unsent: saved } of report.kept_files ?? []) {
      keep(fileNo, { saved }, null);
    }
    for (const event of report.events ?? []) {
      if (!this.events.has(event.event_id)) this.events.set(event.event_id, event);
    }
    const always = answerWith({
      ...{ server_time: this.time, ledger_epoch: this.head.epoch, report_counter: stored },
      events_ack: (report.events ?? []).map(({ event_id }) => event_id),
    });
    if (!isOnSession) return { ...always, ...this.more(asked) };

    const { status: known } = report.markers;
    const isNew = ({ ledger_no }: Status) =>
      known.epoch < this.head.epoch || ledger_no > known.ledger_no;
    // The newest of each household alone, and those in the order of the ledger.
    const newest = new Map(
      this.words
        .filter((word) => word.memberId === memberId && isNew(word.said))
        .map((word) => [word.said.record_id, word.said]),
    );
    const words = [...newest.values()].sort((one, two) => one.ledger_no - two.ledger_no);
    const page = words.slice(0, this.pageSize);
    const isMore = words.length > page.length;
    const upTo = isMore ? (page.at(-1)?.ledger_no ?? 0) : this.head.ledger_no;
    return {
      ...always,
      statuses: page,
      status_marker: { epoch: this.head.epoch, ledger_no: upTo },
      ...{ statuses_more: isMore, min_collect_build: 0, min_collect_now: false },
      ...{ form_test_group: false, trim_cap: 500, trim_days: 7 },
      reference: {
        forms_marker: report.markers.forms,
        places: { list_id: 'synthetic-1', version: report.markers.places_version ?? 1 },
      },
      ...this.more(asked),
    };
  };
}
