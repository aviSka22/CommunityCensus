import { NoAnswer, ServerError } from '@/network/errors';
import { ledgerIn } from '@/services/record-store/known-ledger';
import { readStatus, writeStatus } from '@/services/record-store/phone-status';
import type { DeviceIndex, MemberFile } from '@/storage/device-index';

import type { CheckinAnswer, CheckinFile } from './answer-part';
import { applyAnswer } from './checkin-answer';
import { isLater } from './checkin-markers';
import {
  heldToList,
  MOST,
  readFile,
  reportOf,
  type FileSays,
  type PhoneFacts,
} from './checkin-report';
import type { PhoneEvent } from './events-out';
import type { TrustedKeys } from './keys';
import { dayInIndia, type CheckinMoment } from './moments';
import { inOrder, type OtherFile, type OtherFiles } from './other-members';
import type { ReferenceRun } from './reference-run';
import { wordThatItIsOver } from './sender';
import type { CheckinReport, Transport, Way } from './transport';
import { trimDue } from './trim';

/** Who is signed in, with the file in which they are at work. */
export interface OwnFile {
  readonly memberId: string;
  readonly checkin: CheckinFile;
  /** On what a request for them goes. Asked for each one: a sign-in may come in between. */
  readonly way: () => Way;
  /** The server's word that the session is over. From here on the credential takes over. */
  readonly onSessionOver: (word: string) => void;
}

export interface CheckinRun {
  /** Null where nobody is signed in. The others on this phone are asked about all the same. */
  readonly own: OwnFile | null;
  readonly moment: CheckinMoment;
  /** Ends it, and the request that is on its way. */
  readonly signal: AbortSignal;
  /** The server has lost households, of whomever. They wait to go once more. */
  readonly onLost: () => void;
}

export interface CheckinParts {
  readonly transport: Pick<Transport, 'checkIn'>;
  readonly keys: TrustedKeys;
  /** The members' files, and what the phone knows of them beside. The app's local store is one. */
  readonly open: {
    readonly others: OtherFiles;
    readonly beside: Pick<DeviceIndex, 'of' | 'change'>;
  };
  /** What the report says of the app and of the phone. It never fails. */
  readonly facts: () => Promise<PhoneFacts>;
  /** The form and the lists of who is signed in. */
  readonly reference: ReferenceRun;
  readonly newId: () => string;
  readonly now: () => Date;
}

/** The server says its later words page by page. More than so many pages wait for the next time. */
const MOST_PAGES = 10;

/** One file of a member, for as long as something is done with it. */
interface NamedFile {
  readonly fileNo: number;
  /**
   * Null where it does not open now, or fails on the way: one that is only lent then waits for the
   * next check-in. Only the file in which a member is at work lets its failure through.
   */
  readonly whileOpen: <T>(work: (file: CheckinFile) => Promise<T>) => Promise<T | null>;
}

interface Member {
  readonly memberId: string;
  /** Null for everybody but who is signed in. */
  readonly own: OwnFile | null;
  /** The one that they collect in first, and then those that were set aside (PA-47). */
  readonly files: readonly NamedFile[];
}

/** What a file knows of the server. */
interface Known {
  /** Of its ledger. */
  readonly epoch: number;
  readonly isOfToday: boolean;
}
/** No file of theirs opens now, or nobody has looked. */
const NOTHING_KNOWN: Known = { epoch: 0, isOfToday: false };

/** What came of one request for a member. */
interface Heard {
  readonly answer: CheckinAnswer;
  /** The server has more to say at once. */
  readonly isMore: boolean;
  /**
   * Those that took it in. One that did not is left out of the next page: it would hold back what the
   * server has to say for the others.
   */
  readonly files: readonly NamedFile[];
}

/** Only so much is asked before anything is written. What does not fit after that takes all back. */
const isAnswer = (reply: unknown): reply is CheckinAnswer => {
  const { server_time, report_counter, events_ack, resend } = (reply ?? {}) as Record<
    string,
    unknown
  >;
  return (
    typeof server_time === 'string' &&
    Number.isSafeInteger(report_counter) &&
    Array.isArray(events_ack) &&
    Array.isArray(resend)
  );
};

/** Nobody else would fare better without a network, or with a server that is busy or down. */
const isOfAll = (error: unknown): boolean =>
  error instanceof NoAnswer ||
  (error instanceof ServerError && (error.status >= 500 || error.status === 429));

/**
 * The check-in (sync-protocol, section 4): after the households, and at its moments alone, one
 * request for who is signed in, and one a day for each other member with a file on this phone. What
 * fails for one holds back no other. It fails where it did not come to its end for who is signed in.
 * What an answer has brought by then stays, and the next moment asks for the rest.
 */
export function createCheckin(parts: CheckinParts): (run: CheckinRun) => Promise<void> {
  const { transport, keys, open, facts, reference, newId, now } = parts;
  const { others, beside } = open;

  /** Open for one piece of work at a time. During a request its member can have it back. */
  const lent = (file: OtherFile): NamedFile => ({
    fileNo: file.fileNo,
    async whileOpen(work) {
      const households = await others.open(file).catch(() => null);
      if (households === null) return null;
      try {
        return await work(households.checkin);
      } catch {
        return null;
      } finally {
        await households.close().catch(() => undefined);
      }
    },
  });

  function membersHere(own: OwnFile | null): readonly Member[] {
    const files = [...others.list()].sort(inOrder);
    const lentOf = (memberId: string) =>
      files.filter((file) => file.memberId === memberId).map(lent);
    const rest = new Set(files.map(({ memberId }) => memberId));
    if (own !== null) rest.delete(own.memberId);
    const members = [...rest].map((memberId) => ({ memberId, own: null, files: lentOf(memberId) }));
    if (own === null) return members;
    const { memberId, checkin } = own;
    const current = beside.of(memberId).files.findLast(({ kept }) => kept === null);
    const atWork: NamedFile = { fileNo: current?.fileNo ?? 1, whileOpen: (work) => work(checkin) };
    return [{ memberId, own, files: [atWork, ...lentOf(memberId)] }, ...members];
  }

  /**
   * A file that was set aside is told of once, by an ID that is made before anything else and stays
   * beside the files: also a file that is itself set aside later does not take it along.
   */
  async function setAsideToTell(memberId: string): Promise<readonly PhoneEvent[]> {
    const named = (file: MemberFile): MemberFile =>
      file.kept === null || file.kept.event !== undefined
        ? file
        : { ...file, kept: { ...file.kept, event: { id: newId(), isTold: false } } };
    if (beside.of(memberId).files.some(({ kept }) => kept !== null && kept.event === undefined)) {
      await beside
        .change(memberId, (here) => ({ ...here, files: here.files.map(named) }))
        // Then it is told another time.
        .catch(() => undefined);
    }
    return beside.of(memberId).files.flatMap(({ fileNo, kept }): readonly PhoneEvent[] => {
      if (kept?.event === undefined || kept.event.isTold) return [];
      const detail = { reason: kept.because, file_no: fileNo };
      return [{ event_id: kept.event.id, kind: 'store_event', detail }];
    });
  }

  async function noteTold(memberId: string, told: ReadonlySet<string>): Promise<void> {
    const marked = (file: MemberFile): MemberFile =>
      file.kept?.event === undefined || !told.has(file.kept.event.id)
        ? file
        : { ...file, kept: { ...file.kept, event: { ...file.kept.event, isTold: true } } };
    await beside
      .change(memberId, (here) => ({ ...here, files: here.files.map(marked) }))
      // It stands in the file as told, and goes no second time from there.
      .catch(() => undefined);
  }

  async function ask(
    { memberId, own }: Member,
    way: Way,
    report: CheckinReport,
    signal: AbortSignal,
  ): Promise<{ readonly answer: CheckinAnswer; readonly isOnSession: boolean }> {
    async function asking(on: Way, what: CheckinReport) {
      const answer = await transport.checkIn(memberId, on, what, signal);
      if (!isAnswer(answer)) throw new NoAnswer('unreadable');
      return { answer, isOnSession: on === 'session' };
    }
    try {
      return await asking(way, report);
    } catch (error) {
      const word = way === 'session' ? wordThatItIsOver(error) : null;
      if (word === null) throw error;
      own?.onSessionOver(word);
      return asking('credential', { ...report, held_listed: [] });
    }
  }

  /** All of it in each file that the report has asked for, and in no other. */
  async function apply(
    { files }: Member,
    answer: CheckinAnswer,
    says: readonly FileSays[],
    onLost: () => void,
  ): Promise<{ readonly isNewEpoch: boolean; readonly took: readonly NamedFile[] }> {
    let isNewEpoch = false;
    const took: NamedFile[] = [];
    for (const [at, one] of files.entries()) {
      const said = says.find(({ fileNo }) => fileNo === one.fileNo);
      if (said === undefined) continue;
      await one.whileOpen(async (file) => {
        const changes = new Set<'records' | 'saved'>();
        const changed = (what: 'records' | 'saved') => void changes.add(what);
        const applied = await applyAnswer(file, { answer, keys, changed });
        took.push(one);
        // The form that they collect with stands in the first one alone.
        if (at === 0) isNewEpoch = applied.isNewEpoch;
        // What could not be trimmed is due again the next time.
        await trimDue(file, { answer, keys, asked: said.due, changed }).catch(() => undefined);
        if (changes.size > 0) file.tell('records');
        if (!changes.has('saved')) return;
        onLost();
        await file.member.noteWaiting().catch(() => undefined);
        file.tell('saved');
      });
    }
    return { isNewEpoch, took };
  }

  /** Null where no file of the member opens. */
  async function checkIn(
    member: Member,
    { signal, onLost }: Pick<CheckinRun, 'signal' | 'onLost'>,
  ): Promise<Heard | null> {
    const { memberId, own, files } = member;
    const way = own?.way() ?? 'credential';
    const setAside = await setAsideToTell(memberId);
    const { report: known } = beside.of(memberId);
    const heldAfter =
      own !== null && way === 'session'
        ? (await readStatus(own.checkin.member.database, 'held_to_list')) || null
        : null;
    const says: FileSays[] = [];
    for (const { fileNo, whileOpen } of files) {
      const reading = { fileNo, newId, before: says, known, beside: setAside, heldAfter };
      const one = await whileOpen((file) => readFile(file, reading));
      if (one !== null) says.push(one);
    }
    const [first, ...rest] = says;
    const report = first?.report ?? null;
    if (first === undefined || report === null) return null;

    await beside
      .change(memberId, (here) => ({ ...here, report }))
      // The number stands in the file too, and the server's own answer says the highest one.
      .catch(() => undefined);
    const asked = reportOf({
      ...{ says: [first, ...rest], report, here: beside.of(memberId), facts: await facts() },
      phoneTime: `${now().toISOString().slice(0, 19)}Z`,
      formInUse: own === null ? null : reference.formInUse(),
      placesVersion: own === null ? null : await reference.placesVersion(),
    });
    const { answer, isOnSession } = await ask(member, way, asked, signal);

    const { isNewEpoch, took } = await apply(member, answer, says, onLost);
    // The numbers of the versions that the phone holds say nothing to a server that was put back.
    if (own !== null && isNewEpoch) reference.beginAgain();
    const told = new Set(answer.events_ack);
    if (setAside.some(({ event_id: id }) => told.has(id))) await noteTold(memberId, told);
    if (own !== null && isOnSession && heldAfter !== null) {
      const listed = heldToList(says);
      const last = listed.length < MOST.held ? undefined : listed.at(-1);
      await own.checkin
        .write((transaction) => writeStatus(transaction, 'held_to_list', last?.record_id ?? ''))
        // Then they are named once more, and are released once all the same.
        .catch(() => undefined);
    }

    const { statuses_more: isMore, status_marker: upTo } = answer;
    // A page that brings the phone no further would come again for ever.
    const isFurther = !!upTo && isLater(upTo, asked.markers.status);
    return { answer, isMore: isMore === true && isFurther, files: took };
  }

  /** Which ledger the file of a member knows, and whether the server has answered for them today. */
  async function knownBy({ files }: Member): Promise<Known> {
    for (const { whileOpen } of files) {
      const found = await whileOpen(async ({ member: { database } }) => ({
        epoch: (await ledgerIn(database)).ledgerEpoch,
        last: (await readStatus(database, 'last_contact_at')) ?? '',
      }));
      if (found === null) continue;
      const { epoch, last } = found;
      const isOfToday = last !== '' && dayInIndia(last) === dayInIndia(now().getTime());
      return { epoch, isOfToday };
    }
    return NOTHING_KNOWN;
  }

  return async ({ own, moment, signal, onLost }) => {
    /** The last answer for who is signed in. */
    const ofOwn: { answer: CheckinAnswer | null } = { answer: null };
    let trouble: unknown = new NoAnswer('stopped');
    /** The newest ledger that any file knows. A receipt has told of a newer one, and not of which. */
    let newest = moment === 'newer_epoch' ? Infinity : 0;
    let isAnswering = true;

    async function ask(member: Member): Promise<void> {
      try {
        let last: CheckinAnswer | null = null;
        let { files } = member;
        for (let page = 1; page <= MOST_PAGES; page += 1) {
          const heard = await checkIn({ ...member, files }, { signal, onLost });
          last = heard?.answer ?? last;
          if (heard?.isMore !== true) break;
          ({ files } = heard);
        }
        if (member.own !== null) ofOwn.answer = last;
        newest = Math.max(newest, (await knownBy(member)).epoch);
      } catch (error) {
        if (member.own !== null) trouble = error;
        isAnswering = !isOfAll(error);
      }
    }

    // Whoever has the app is asked about at each of its moments. For everybody else once a day is
    // enough (PA-68).
    const passedOver: (Known & { readonly member: Member })[] = [];
    for (const member of membersHere(own)) {
      if (signal.aborted || !isAnswering) break;
      const known = member.own === null ? await knownBy(member) : NOTHING_KNOWN;
      newest = Math.max(newest, known.epoch);
      if (known.isOfToday) passedOver.push({ member, ...known });
      else await ask(member);
    }
    // But where the ledger is a newer one than their file knows, the server may have lost what they
    // have sent, and that does not wait.
    for (const { member, epoch } of passedOver) {
      if (signal.aborted || !isAnswering) break;
      if (epoch < newest) await ask(member);
    }
    if (own === null) return;
    if (ofOwn.answer === null) throw trouble;
    await reference.fetchNew(ofOwn.answer, signal);
  };
}
