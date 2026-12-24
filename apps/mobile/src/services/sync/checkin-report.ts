import { tallyIn } from '@/services/record-store/declined-tally';
import { readStatus, writeStatus } from '@/services/record-store/phone-status';
import { BYTE_FORMAT } from '@/services/record-store/serialise';
import type { Receipt } from '@/services/record-store/types';
import type { Transaction } from '@/storage/database';
import type { MemberHere } from '@/storage/device-index';

import { CHECKIN_STRUCTURE, type CheckinFile } from './answer-part';
import { isLater, markersIn, type LedgerPlace, type Markers } from './checkin-markers';
import { eventsToTell, makeEvents, type PhoneEvent } from './events-out';
import type { CheckinReport } from './transport';
import { dueToTrim } from './trim';

/** What the report says of the app and of the phone. Nothing in it says who uses them. */
export type PhoneFacts = Pick<
  CheckinReport,
  | 'app_version'
  | 'app_build'
  | 'platform'
  | 'os_version'
  | 'model'
  | 'cipher_version'
  | 'rooted'
  | 'free_space_mb'
>;

type From = Pick<Transaction, 'all'>;
type HeldListed = CheckinReport['held_listed'][number];

/** The server refuses a whole report for one entry too many, or for one text that is too long. */
export const MOST = { events: 50, held: 200, due: 500, kept: 100, villages: 2000, letters: 100 };
const LARGEST = 2 ** 31 - 1;

/** The structures that brought what is reported from them (S10, S13). */
const FORMS_STRUCTURE = 3;
const TALLY_STRUCTURE = 4;

type ReportNo = NonNullable<MemberHere['report']>;

/** What one file says of itself, and what it has to tell. */
export interface FileSays {
  readonly fileNo: number;
  readonly structure: number;
  /** Only of the file that the report is about: which one it is. */
  readonly report: ReportNo | null;
  readonly markers: Markers;
  readonly forms: number;
  readonly counts: CheckinReport['counts'];
  readonly highestReceipt: CheckinReport['highest_receipt'];
  readonly declined: CheckinReport['declined'];
  readonly events: readonly PhoneEvent[];
  readonly held: readonly HeldListed[];
  readonly due: readonly Receipt[];
}

export interface ReadingFile {
  readonly fileNo: number;
  readonly newId: () => string;
  /** What was read of this member's other files. All of them share the room of one report. */
  readonly before: readonly FileSays[];
  /** How the server knows the files of this member. Undefined before the first report. */
  readonly known: MemberHere['report'];
  /** What the phone knows beside the files and has not told yet. */
  readonly beside: readonly PhoneEvent[];
  /** Those held for want of a sign-in, from after this one on. Null: they are not asked for. */
  readonly heldAfter: string | null;
}

async function countsIn(from: From): Promise<CheckinReport['counts']> {
  const inState = (state: string) => `count(*) FILTER (WHERE state = '${state}') AS ${state}`;
  const [counts] = await from.all<CheckinReport['counts']>(
    `SELECT ${['saved', 'received', 'held', 'secured', 'trimmed'].map(inState).join(', ')},
       count(*) FILTER (WHERE stuck = 1) AS stuck,
       count(*) FILTER (WHERE change_not_sent = 1) AS change_not_sent
     FROM record`,
  );
  if (counts === undefined) throw new Error('A count gives one row.');
  return { ...counts };
}

/**
 * One more report on the files of this member. What stands beside the files comes first: a fresh
 * file knows nothing of the reports that were made of the one before it (PA-47).
 */
async function countReport(
  transaction: Transaction,
  known: MemberHere['report'],
  newId: () => string,
): Promise<ReportNo> {
  const fileId = known?.fileId ?? ((await readStatus(transaction, 'file_id')) || newId());
  const counted = Number((await readStatus(transaction, 'report_counter')) || 0);
  const counter = Math.max(known?.counter ?? 0, counted) + 1;
  await writeStatus(transaction, 'file_id', fileId);
  await writeStatus(transaction, 'report_counter', String(counter));
  return { fileId, counter };
}

/** What the server took on the credential because nobody was signed in (PA-34), as it has it. */
const heldForWantOfSignIn = (from: From, after: string) =>
  from.all<HeldListed>(
    `SELECT DISTINCT record.id AS record_id, receipt.payload_hash
     FROM record JOIN receipt
       ON receipt.record_id = record.id AND receipt.rev = record.received_rev
     WHERE record.hold_reason = 'no_live_sign_in' AND record.server_status IS NULL
       AND record.state <> 'saved' AND record.id > ?
     ORDER BY record.id LIMIT ?`,
    after,
    MOST.held,
  );

/**
 * What a file has to say, in one transaction with what it has to tell from now on. The first one
 * that opens is the one that the report is about, and speaks for the phone too. A file that is only
 * lent keeps its structure, so of an old one is said what it knows.
 */
export const readFile = (
  { member: { structure }, now, write }: CheckinFile,
  { fileNo, newId, before, known, beside, heldAfter }: ReadingFile,
): Promise<FileSays> =>
  write(async (transaction) => {
    const isFirst = before.length === 0;
    const report = isFirst ? await countReport(transaction, known, newId) : null;
    const canTell = structure >= CHECKIN_STRUCTURE;
    const ofPhone = isFirst ? beside : [];
    if (canTell) await makeEvents(transaction, { newId, now: now(), beside: ofPhone });
    const roomFor = (what: 'events' | 'due') =>
      before.reduce((left, file) => left - file[what].length, MOST[what]);

    const [form] =
      structure < FORMS_STRUCTURE
        ? []
        : await transaction.all<{ marker: number }>('SELECT marker FROM form_state');
    const [newest] = await transaction.all<LedgerPlace>(
      `SELECT ledger_epoch AS epoch, ledger_no FROM receipt
       ORDER BY ledger_epoch DESC, ledger_no DESC LIMIT 1`,
    );
    const tally = structure < TALLY_STRUCTURE ? [] : await tallyIn(transaction);
    return {
      ...{ fileNo, structure, report },
      markers: await markersIn(transaction),
      forms: form?.marker ?? 0,
      counts: await countsIn(transaction),
      highestReceipt: newest === undefined ? null : { ...newest },
      declined: tally.map(({ villageId: village_id, count }) => ({ village_id, count })),
      events: canTell
        ? await eventsToTell(transaction, roomFor('events'))
        : ofPhone.slice(0, MOST.events),
      held: heldAfter === null ? [] : await heldForWantOfSignIn(transaction, heldAfter),
      due: await dueToTrim(transaction, structure, roomFor('due')),
    };
  });

const lowest = (places: readonly LedgerPlace[]): LedgerPlace =>
  places.reduce((low, one) => (isLater(low, one) ? one : low));

const short = (text: string) => [...text.replaceAll('\0', '')].slice(0, MOST.letters).join('');
const whole = (count: number) => Math.min(Math.max(0, Math.trunc(count) || 0), LARGEST);

/** In the order in which they are asked for, whatever file each is in. */
export const heldToList = (says: readonly FileSays[]): readonly HeldListed[] =>
  says
    .flatMap(({ held }) => held)
    .sort((one, two) => (one.record_id < two.record_id ? -1 : 1))
    .slice(0, MOST.held);

export interface WholeReport {
  /** The files that opened. The first of them is the one that the report is about. */
  readonly says: readonly [FileSays, ...FileSays[]];
  readonly report: ReportNo;
  readonly here: MemberHere;
  readonly facts: PhoneFacts;
  readonly phoneTime: string;
  /** Of who is signed in: what a new form is begun on, and which list of places is held. */
  readonly formInUse: number | null;
  readonly placesVersion: number | null;
}

/**
 * One request for all files of a member (PA-47). What the server has to say is worked out from the
 * lowest markers among them, and each file takes from it what is new to it.
 */
export function reportOf(all: WholeReport): CheckinReport {
  const { says, report, here, facts, phoneTime, formInUse, placesVersion } = all;
  const [first] = says;
  const secured = lowest(
    says.map(({ markers }) => ({ epoch: markers.epoch, ledger_no: markers.securedUpTo })),
  );
  // A file from before the check-in never takes a later word, so it holds back nobody's.
  const hearing = says.filter(({ structure }) => structure >= CHECKIN_STRUCTURE);
  const status = lowest((hearing.length > 0 ? hearing : says).map(({ markers }) => markers.status));
  // Whatever the reason why another one does not speak for itself, the server hears what waits in it.
  const besides = here.files.filter(({ fileNo }) => fileNo !== first.fileNo);
  return {
    app_version: short(facts.app_version),
    app_build: whole(facts.app_build),
    platform: facts.platform,
    os_version: short(facts.os_version),
    model: short(facts.model),
    schema_version: first.structure,
    byte_format: BYTE_FORMAT,
    form_version_in_use: formInUse,
    cipher_version: short(facts.cipher_version),
    rooted: facts.rooted,
    free_space_mb: facts.free_space_mb === null ? null : whole(facts.free_space_mb),
    phone_time: phoneTime,
    counts: first.counts,
    highest_receipt: first.highestReceipt,
    declined: first.declined.slice(0, MOST.villages),
    file_id: report.fileId,
    file_no: first.fileNo,
    report_counter: report.counter,
    kept_files: besides
      .slice(-MOST.kept)
      .map(({ fileNo, waiting }) => ({ file_no: fileNo, unsent: waiting })),
    events: says.flatMap(({ events }) => events),
    held_listed: [...heldToList(says)],
    trim_due: says.flatMap(({ due }) => due),
    markers: {
      ledger_epoch: secured.epoch,
      secured_up_to: secured.ledger_no,
      ...{ status, forms: first.forms, places_version: placesVersion },
    },
  };
}
