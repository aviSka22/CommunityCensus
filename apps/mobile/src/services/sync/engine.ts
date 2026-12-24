import type { Ending, Noted, Notes } from '@/services/record-store/sending';
import type { RecordStore } from '@/services/record-store/store';

import { BATCH, createBatchSize } from './batching';
import type { CheckinRun } from './checkin';
import type { PauseReason, SyncEvent, SyncStatus, Trigger } from './events';
import { createMoments, type Moments } from './moments';
import { createOneRun, either, type Found, type OneRun } from './one-run';
import { createOtherMembers, type OtherFile, type OtherFiles } from './other-members';
import { createScheduler, inWords, type EngineClock } from './scheduler';
import type { BatchParts, Run, SenderState } from './sender';
import type { Way } from './transport';

type Households = Pick<
  RecordStore,
  'memberId' | 'sending' | 'checkin' | 'subscribe' | 'countWaiting'
>;

/** The households that are open on this phone. The app's local store is one. */
export interface OpenHouseholds {
  /** Of who is signed in. Null where nobody is, or where the first gate is closed. */
  readonly records: () => Households | null;
  /** How many of theirs wait in files that were set aside. */
  readonly keptWaiting: () => number;
  readonly others: OtherFiles;
}

/**
 * The check-in of S17, after the households. It is asked for only when one is due, and with no file
 * lent, so it can open any. One that fails waits for the next moment.
 */
export type AfterBatches = (run: CheckinRun) => Promise<void>;

export interface EngineParts extends BatchParts {
  readonly open: OpenHouseholds;
  readonly clock: EngineClock;
  /** From 0 to 1, anew at each call. */
  readonly chance: () => number;
  /** The server's time when it last gave tokens to who is signed in. */
  readonly serverTime: () => string | null;
  readonly afterBatches?: AfterBatches;
}

export interface Engine {
  /**
   * One run. Null where another is under way, where a busy server is to be left alone, and where
   * nothing is open. It never fails: how it went is in the `Run`, for who is signed in, and in the
   * events. `budget` ends it before its time.
   */
  run(trigger: Trigger, budget?: AbortSignal): Promise<Run | null>;
  /** When the run that is under way is over, and at once where there is none. */
  whenIdle(): Promise<void>;
  /** Whether a household of who is signed in is in a request now. */
  isSending(recordId: string): boolean;
  /** When it is in none any more. Its state is then read again: a receipt may have come. */
  whenSettled(recordId: string): Promise<void>;
  /** The same object until something in it changes. */
  readonly status: () => SyncStatus;
  /** Whose households are in a request, and how the last run ended. */
  readonly state: () => SenderState;
  /** Told of each event, and with null where only the status has changed. */
  readonly subscribe: (listener: (event: SyncEvent | null) => void) => () => void;
  /** Who is signed in may be someone else now, or nobody. The request of the one before ends. */
  follow(): void;
  /** The app is before the member, or has left them. Only before them do waits end by themselves. */
  inFront(isInFront: boolean): Promise<void>;
}

/** The clock of a phone that is so far behind the server's makes every certificate look too new. */
const WRONG_DATE_MS = 24 * 60 * 60 * 1000;
const NOBODY: ReadonlySet<string> = new Set();

/** Who is signed in, and what the engine knows of them beside their households. */
interface Own {
  readonly records: Households;
  /** When all that follows has been read from their file. */
  ready: Promise<void>;
  isReady: boolean;
  notes: Notes;
  moments: Moments;
  /** The server's word that their session is over (PA-34). */
  sessionOver: string | null;
  waiting: number;
}

/** What the phone or its member can do something about. */
function reasonFor({ ending, cut }: Found): PauseReason | null {
  if (cut?.ending === 'certificate_date') return 'certificate_date';
  if (cut === null) return ending === 'sign_in_needed' ? 'sign_in' : null;
  if (cut.cutOff === 'busy') return 'server_busy';
  return cut.cutOff === 'server' ? null : 'no_network';
}

/**
 * The full engine (sync-protocol, sections 4 to 6): one run at a time, the households first and the
 * check-in after them, and only at its moments. What has no stored receipt is Saved on the storage,
 * whatever becomes of a run, and goes again.
 */
export function createEngine(parts: EngineParts): Engine {
  const { open, clock, chance, transport, keys, afterBatches } = parts;
  const others = {
    ...createOtherMembers({ list: () => open.others.list() }),
    open: (file: OtherFile) => open.others.open(file),
  };
  const scheduler = createScheduler({ clock, chance, act: () => void run('timer') });
  const listeners = new Set<(event: SyncEvent | null) => void>();
  const now = () => inWords(clock.now());

  let own: Own | null = null;
  let leave = (): void => undefined;
  /** While nobody is signed in, the others on this phone are asked about at the same moments. */
  const nobodys = createMoments(() => clock.now().getTime(), undefined);
  const momentsOf = (one: Own | null): Moments => one?.moments ?? nobodys;
  /** What stands in the first file that opens is where the app was left. Later the engine knows. */
  let isRecalled = false;
  let size = createBatchSize();
  let paused: PauseReason | null = null;
  let putOff = NOBODY;

  /** Ends the run that is under way. */
  let running: AbortController | null = null;
  let underWay: Promise<void> = Promise.resolve();
  /** Saved during the run, or lost by the server. It is found before that run ends. */
  let isSavedMeanwhile = false;
  /** The run has heard that the server has lost some. */
  let isAnyLost = false;
  /** Came during a run whose request may belong to a network, or a member, that is gone. */
  let comesAgain: Trigger | null = null;

  let state: SenderState = { sendingFor: null, last: null };
  let status: SyncStatus = {
    ...{ waiting: 0, isRunning: false, inFlight: [], nextRunAt: null, last: null },
    ...{ paused: null, batchSize: BATCH, sessionOver: null },
  };

  function tell(event: SyncEvent | null): void {
    const { last_run_at: at, last_run_result: result } = own?.notes ?? {};
    const isKnown = at !== undefined && result !== undefined;
    const next: SyncStatus = {
      waiting: own?.waiting ?? 0,
      isRunning: running !== null,
      inFlight: own?.records.sending.inFlight.ids() ?? [],
      nextRunAt: running === null ? scheduler.nextAt() : null,
      last: isKnown ? { result: result as Ending, at } : null,
      ...{ paused, batchSize: size.now(), sessionOver: own?.sessionOver ?? null },
    };
    if (JSON.stringify(next) !== JSON.stringify(status)) status = next;
    listeners.forEach((listener) => listener(event));
  }

  function pause(reason: PauseReason | null): void {
    if (reason === paused) return;
    paused = reason;
    tell(reason === null ? { kind: 'resumed' } : { kind: 'paused', reason });
  }

  async function count(one: Own): Promise<void> {
    const counted = await one.records.countWaiting().catch(() => null);
    if (counted !== null) one.waiting = counted + open.keptWaiting();
    if (one === own) tell(null);
  }

  /** Only what has changed is written, so that a run which found nothing writes nothing. */
  async function write(
    one: Own,
    said: Readonly<Partial<Record<Noted, string | null>>>,
  ): Promise<void> {
    const changed = Object.entries(said).filter(
      ([key, value]) => (one.notes[key as Noted] ?? null) !== value,
    );
    if (changed.length === 0) return;
    const all = Object.entries({ ...one.notes, ...Object.fromEntries(changed) });
    one.notes = Object.fromEntries(all.filter(([, value]) => value !== null)) as Notes;
    // Where it fails, the next start goes on from what stood there before.
    await one.records.sending.note(Object.fromEntries(changed)).catch(() => undefined);
  }

  /** Reads what was written down for this member. The app goes on where it was left. */
  async function recall(one: Own): Promise<void> {
    one.notes = await one.records.sending.notes().catch((): Notes => ({}));
    const { app_left_at, sending_on_credential, batch_size, wait_step, next_run_at, sync_paused } =
      one.notes;
    one.moments = createMoments(() => clock.now().getTime(), app_left_at);
    one.sessionOver = sending_on_credential ?? null;
    if (!isRecalled) {
      isRecalled = true;
      size = createBatchSize(Number(batch_size ?? BATCH));
      paused = (sync_paused as PauseReason | undefined) ?? null;
      const heldUntil = paused === 'server_busy' ? (next_run_at ?? null) : null;
      scheduler.goOnFrom({ step: Number(wait_step ?? 0), heldUntil });
    }
    one.isReady = true;
    await count(one);
  }

  function follow(): void {
    const records = open.records();
    if (records === (own?.records ?? null)) return;
    leave();
    leave = () => undefined;
    const isAnother = records?.memberId !== own?.records.memberId;
    // The file of the one before is being closed. What was on its way is Saved, and goes again.
    if (isAnother) running?.abort();
    if (paused === 'sign_in') pause(null);
    if (records === null) {
      own = null;
      return tell(null);
    }
    const one: Own = {
      records,
      ready: Promise.resolve(),
      isReady: false,
      notes: {},
      moments: createMoments(() => clock.now().getTime(), undefined),
      sessionOver: null,
      waiting: isAnother ? 0 : (own?.waiting ?? 0),
    };
    own = one;
    one.ready = recall(one);
    const stop = records.subscribe((what) => {
      if (what !== 'drafts') void count(one);
    });
    leave = () => void stop();
    tell(null);
  }

  /** No connection can be made while the phone's date lies before that of the certificate. */
  function isDateWrong(newest: string | null): boolean {
    const known = [newest, parts.serverTime()].map((time) => Date.parse(time ?? '') || 0);
    return Math.max(...known) - clock.now().getTime() > WRONG_DATE_MS;
  }

  const isSessionOver = () => (own?.sessionOver ?? null) !== null;
  /** The member for whom a run was begun is still the one who is signed in. */
  const isStill = (one: Own | null) => own?.records.memberId === one?.records.memberId;
  /** In whose name something is asked, and on what. */
  const asking = (one: Own) => ({
    memberId: one.records.memberId,
    // Of whoever is signed in now: with a new sign-in the session is asked again.
    way: (): Way => (isStill(one) && isSessionOver() ? 'credential' : 'session'),
    onSessionOver: (word: string) => void (one.sessionOver = word),
  });

  /** Only where one is due. The households have gone by now, and no file is lent. */
  async function checkIn(one: Own | null, signal: AbortSignal): Promise<void> {
    if (afterBatches === undefined) return;
    const moment = momentsOf(one).take();
    if (moment === null) return;
    const whose = one && { ...asking(one), checkin: one.records.checkin };
    const onLost = () => void (isSavedMeanwhile = isAnyLost = true);
    try {
      await afterBatches({ own: whose, moment, signal, onLost });
    } catch {
      return;
    }
    if (one !== null) await write(one, { last_checkin_at: now() });
  }

  function begin(one: Own | null, signal: AbortSignal): OneRun {
    const askOfLedger = async () => {
      momentsOf(one).come('newer_epoch');
      await checkIn(one, signal);
    };
    return createOneRun({
      ...{ transport, keys, size, signal, others, putOff, isDateWrong },
      own: one && { ...asking(one), sending: one.records.sending },
      askOfLedger: afterBatches ? askOfLedger : null,
      onRequest(_recordIds, isOwn) {
        state = { ...state, sendingFor: isOwn ? (one?.records.memberId ?? null) : null };
        tell(null);
      },
      onSettled: (recordIds, isOwn) =>
        tell(isOwn && isStill(one) ? { kind: 'record_changed', recordIds } : null),
    });
  }

  /** What the next run has to know, also after a new start of the app. */
  async function noteRun(ending: Ending | null): Promise<void> {
    const one = own;
    if (one === null) return;
    const { step, heldUntil } = scheduler.waited();
    const said = {
      batch_size: size.now() === BATCH ? null : String(size.now()),
      wait_step: step === 0 ? null : String(step),
      next_run_at: heldUntil ?? scheduler.nextAt(),
      sync_paused: paused,
      ...(ending !== null && { last_run_at: now(), last_run_result: ending }),
    };
    if (!one.isReady) await one.ready;
    await write(one, { ...said, sending_on_credential: one.sessionOver });
  }

  /** A second run is never started. What it was asked for is done by this one, or right after it. */
  function during(trigger: Trigger): null {
    if (trigger === 'saved') isSavedMeanwhile = true;
    if (trigger === 'opened' || trigger === 'network') comesAgain = trigger;
    const one = own;
    void (one?.ready ?? Promise.resolve()).then(() => momentsOf(one).heard(trigger));
    return null;
  }

  /** Nothing is waited for from the end of a run to here, so no trigger can fall in between. */
  function release(isComplete: boolean): void {
    running = null;
    const again = comesAgain;
    comesAgain = null;
    if (again !== null && !isComplete) void run(again);
  }

  /** Nobody is signed in: whether there is anything to do for the others on this phone. */
  function isForOthers(trigger: Trigger): boolean {
    if (others.toSend(null).length > 0) return true;
    const mayBeDue = nobodys.due() !== null || trigger === 'background';
    return afterBatches !== undefined && mayBeDue && open.others.list().length > 0;
  }

  const isAnyWaiting = () =>
    (own?.waiting ?? 0) > 0 || open.others.list().some(({ waiting }) => waiting > 0);

  async function go(trigger: Trigger, signal: AbortSignal): Promise<Run | null> {
    const one = own;
    await one?.ready;
    momentsOf(one).heard(trigger);
    if (scheduler.isHeld()) {
      scheduler.askedWhileHeld();
      return null;
    }
    if (one === null && !isForOthers(trigger)) return null;
    if (trigger === 'sync_now' || trigger === 'network') scheduler.beginAgain();
    tell({ kind: 'run_started', trigger });

    const doing = begin(one, signal);
    const isCheckinDue = () => afterBatches !== undefined && momentsOf(one).due() !== null;
    isAnyLost = false;
    do {
      isSavedMeanwhile = false;
      await doing.sendAll();
      state = { ...state, sendingFor: null };
      if (own !== null) await count(own);
      if (!doing.isGoing()) break;
      // In the background nothing is asked for that nobody waits for, but once a day (PA-33).
      const isIdle = !doing.found().hasAsked && (one?.waiting ?? 0) === 0;
      if (trigger === 'background' && isIdle) {
        momentsOf(one).comeDaily(one?.notes.last_checkin_at);
      }
      await checkIn(one, signal);
    } while (doing.isGoing() && (isSavedMeanwhile || isCheckinDue()));

    // Until the run is let go, nothing is waited for: no trigger may fall in between.
    const found = doing.found();
    const { counts, ending, cut } = found;
    // A run that the phone itself has ended says nothing of the server, so the waits stay.
    const isStopped = signal.aborted || cut?.cutOff === 'stopped';
    putOff = found.putOff;
    if (found.hasBrought) scheduler.beginAgain();
    if (!isStopped) {
      scheduler.rest();
      // A run tries each household once. One that it has sent, and that the server has lost, waits.
      const isLeft = found.isLeft || (isAnyLost && isAnyWaiting());
      if (isLeft) scheduler.failed(cut?.busySeconds ?? null);
      if (cut === null && found.nextDue !== null) scheduler.comeAt(found.nextDue);
    } else if (isSavedMeanwhile || scheduler.nextAt() === null) {
      // Else nothing may start one: the sign-in that has ended this one can still come to nothing.
      scheduler.stopped();
    }
    const over = one && { memberId: one.records.memberId, ending, ...counts };
    state = { sendingFor: null, last: isStopped ? state.last : (over ?? state.last) };
    release(cut === null && !isStopped);
    if (!isStopped) pause(reasonFor(found));
    const written = isStill(one)
      ? noteRun(found.hasAskedForOwn && !isStopped ? ending : null)
      : null;
    tell({ kind: 'run_finished', result: ending, counts });
    await written;
    return over;
  }

  function run(trigger: Trigger, budget?: AbortSignal): Promise<Run | null> {
    follow();
    if (running !== null) return Promise.resolve(during(trigger));
    const stop = new AbortController();
    running = stop;
    const signal = budget === undefined ? stop.signal : either(stop.signal, budget);
    const going = go(trigger, signal).finally(() => {
      if (running !== stop) return;
      // It came to nothing: nobody is signed in, or the server is to be left alone.
      release(false);
      tell(null);
    });
    underWay = going.then(
      () => undefined,
      () => undefined,
    );
    return going;
  }

  const inFlight = () => open.records()?.sending.inFlight;
  return {
    run,
    follow,
    whenIdle: () => underWay,
    isSending: (recordId) => inFlight()?.has(recordId) ?? false,
    whenSettled: (recordId) => inFlight()?.whenSettled(recordId) ?? Promise.resolve(),
    status: () => status,
    state: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async inFront(isInFront) {
      scheduler.open(isInFront);
      const one = own;
      if (isInFront) return;
      const at = now();
      if (one === null) return nobodys.left(at);
      await one.ready;
      one.moments.left(at);
      await write(one, { app_left_at: at });
    },
  };
}
