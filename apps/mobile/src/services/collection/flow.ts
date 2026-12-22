import { RecordStoreError, type RecordStore } from '@/services/record-store/store';
import type { Answer, Answers, Draft, Place, YesOrNo } from '@/services/record-store/types';
import { remembered } from '@/services/places';
import type { Clock } from '@/storage/ports';

import {
  CONSENT,
  COUNT,
  FORM_VERSION,
  HOUSEHOLD,
  isAsked,
  isPage,
  NOTICE_VERSION,
  PAGES,
  type Page,
  type Question,
} from './fixed-form';
import { isGiven, problemOf, problemsOn, type Problems } from './hard-checks';
import type { Timing } from './timing';

/** Below this the member is warned before a form opens. It never stops one (Part 8, "Space"). */
export const LOW_SPACE_BYTES = 50_000_000;
/** A typed answer is written down this long after the last key, or when its field is left. */
export const TYPING_PAUSE_MS = 1000;

/** What did not work, for the words of the error state. What was typed stays on the screen. */
export interface Trouble {
  readonly at: 'start' | 'answer' | 'decline' | 'save';
  readonly isFull: boolean;
}

export interface CollectionState {
  readonly stage: 'closed' | 'opening' | 'form' | 'saving' | 'saved';
  readonly page: Page;
  readonly atHome: YesOrNo | null;
  readonly answers: Answers;
  /** The remembered place stands here until the member confirms it or takes another. */
  readonly place: Place | null;
  readonly problems: Problems;
  /** The question to bring into sight. A new object each time it is to move. */
  readonly look: { readonly at: string } | null;
  /** The page was opened from Review, and leads back to it. */
  readonly isChanging: boolean;
  readonly trouble: Trouble | null;
  /** The last family did not agree, and nothing about it was stored. */
  readonly isDeclined: boolean;
  readonly reference: string | null;
}

export interface CollectionParts {
  /** The households of who is signed in. */
  readonly records: () => RecordStore | null;
  readonly freeBytes: () => number;
  readonly clock: Clock;
  readonly timing: Timing;
}

export interface Collection {
  readonly state: () => CollectionState;
  readonly subscribe: (listener: () => void) => () => void;
  readonly timing: Timing;
  /** What is left on the phone, when that is little. */
  lowSpace(): number | null;
  /** Opens a new form, or the unfinished one at its page. */
  start(): Promise<void>;
  /** Told when somebody else may be signed in. The form of the member before is theirs alone. */
  followMember(): void;
  meetAt(atHome: YesOrNo): void;
  /** One tap. The form then moves to the next question that has no answer. */
  choose(code: string, option: string): void;
  type(code: string, text: string): void;
  /** The field was left: its text is written down, and its form is checked. */
  leaveField(code: string): void;
  /** Null while a new place is only half chosen: the old one must not stand in for it. */
  choosePlace(place: Place | null): void;
  next(): Promise<void>;
  /** The page before. From the first one, and after trouble, the form is closed. */
  back(): void;
  /** From Review to one question. */
  change(page: Page, code: string): void;
  save(): Promise<void>;
  /** After trouble. */
  tryAgain(): Promise<void>;
  /** The member leaves the form, or the screen after it. A draft stays if it holds a family. */
  close(): Promise<void>;
}

const CLOSED: CollectionState = {
  stage: 'closed',
  page: 'meeting',
  atHome: null,
  answers: {},
  place: null,
  problems: {},
  look: null,
  isChanging: false,
  trouble: null,
  isDeclined: false,
  reference: null,
};
const ALL_QUESTIONS: readonly Question[] = [...CONSENT, ...HOUSEHOLD];
/** The erasing of a declined draft, among what waits to be written. */
const DECLINE = 'decline';

interface Form {
  readonly records: RecordStore;
  readonly draft: Draft;
}

const isFull = (error: unknown): boolean =>
  error instanceof RecordStoreError && error.trouble === 'storage_full';

/** One household from the first question to the tick. Every answer is in the draft as it is given. */
export function createCollection(parts: CollectionParts): Collection {
  const { timing } = parts;
  const listeners = new Set<() => void>();
  let state = CLOSED;
  /** After a wait it can be the form of somebody else. What was under way then says nothing here. */
  let form: Form | null = null;
  /** The time of the first answer to the notice. */
  let consentAt: string | null = null;
  /** What is not on the storage yet, by what it is, so that only the newest of each is written. */
  const unwritten = new Map<string, () => Promise<void>>();
  let writing: Promise<boolean> = Promise.resolve(true);
  const pauses = new Map<string, ReturnType<typeof setTimeout>>();
  let isMoving = false;

  function set(change: Partial<CollectionState>): void {
    state = { ...state, ...change };
    listeners.forEach((listener) => listener());
  }

  /** Everything that waits, in its order. False when it could not be written; it then still waits. */
  function writeDown(): Promise<boolean> {
    writing = writing.then(async () => {
      for (const [what, write] of unwritten) {
        try {
          await write();
        } catch (error) {
          // What was dropped meanwhile is no trouble of whoever is here now.
          if (unwritten.get(what) !== write) return false;
          set({ trouble: { at: what === DECLINE ? 'decline' : 'answer', isFull: isFull(error) } });
          return false;
        }
        if (unwritten.get(what) === write) unwritten.delete(what);
      }
      if (state.trouble?.at === 'answer') set({ trouble: null });
      return true;
    });
    return writing;
  }

  function keep(what: string, write: (records: RecordStore, draftId: string) => Promise<void>) {
    if (form === null) return;
    const { records, draft } = form;
    unwritten.set(what, () => write(records, draft.recordId));
    void writeDown();
  }
  const keepAnswer = (code: string, answer: Answer) =>
    keep(code, (records, draftId) => records.putAnswer(draftId, null, code, answer));

  function endPause(code: string): void {
    clearTimeout(pauses.get(code));
    if (pauses.delete(code)) keepAnswer(code, state.answers[code] ?? null);
  }
  function dropUnwritten(): void {
    for (const pause of pauses.values()) clearTimeout(pause);
    pauses.clear();
    unwritten.clear();
  }
  /** What is still being typed is an answer too, before anything is decided on the answers. */
  function settle(): Promise<boolean> {
    for (const code of [...pauses.keys()]) endPause(code);
    return writeDown();
  }

  const questionsOn = (page: Page): readonly Question[] =>
    page === 'consent' ? CONSENT : page === 'household' ? HOUSEHOLD : [];
  const without = (code: string): Problems =>
    Object.fromEntries(Object.entries(state.problems).filter(([where]) => where !== code));

  function setAnswer(code: string, answer: Answer): void {
    set({ answers: { ...state.answers, [code]: answer }, problems: without(code) });
  }

  /** Moves to a page once its place in the form is written down with the answers before it. */
  async function moveTo(page: Page): Promise<void> {
    const mine = form;
    timing.begin('step');
    keep('page', (records, draftId) => records.putProgress(draftId, { step: page }));
    const isWritten = await settle();
    if (form !== mine) return;
    if (isWritten) set({ page, problems: {}, look: null, isChanging: false });
    else timing.forget();
  }

  function stopAt(page: Page, problems: Problems, isChanging: boolean): void {
    const [first] = Object.keys(problems);
    set({ page, problems, isChanging, look: first === undefined ? null : { at: first } });
  }

  /** Nothing about a family that does not agree is stored, whatever was written before. */
  async function forget(mine: Form): Promise<void> {
    const { records, draft } = mine;
    dropUnwritten();
    unwritten.set(DECLINE, () => records.forgetDeclined(draft.recordId));
    if (!(await writeDown()) || form !== mine) return;
    form = null;
    set({ ...CLOSED, isDeclined: true });
  }

  /** What the record is to say: every question that was asked, and null where it was left open. */
  const finalAnswers = (): Answers =>
    Object.fromEntries(
      ALL_QUESTIONS.filter((question) => isAsked(question, state.answers)).map(({ code }) => [
        code,
        state.answers[code] ?? null,
      ]),
    );

  async function open(): Promise<void> {
    const records = parts.records();
    set({ ...CLOSED, stage: 'opening' });
    try {
      if (records === null) throw new Error('No store is open.');
      const [unfinished] = await records.listDrafts();
      const draft = unfinished ?? (await records.createDraft(FORM_VERSION, PAGES[0]));
      const place = draft.place ?? (await remembered(records));
      if (records !== parts.records()) throw new Error('Somebody else signed in meanwhile.');
      form = { records, draft };
      consentAt = draft.consentAt;
      const { atHome, answers, step } = draft;
      set({ stage: 'form', page: isPage(step) ? step : PAGES[0], atHome, answers, place });
    } catch (error) {
      timing.forget();
      // Neither the form of the member before nor its trouble is for whoever is here now.
      if (records !== parts.records()) return set(CLOSED);
      set({ trouble: { at: 'start', isFull: isFull(error) } });
    }
  }

  async function save(): Promise<void> {
    const mine = form;
    if (mine === null || state.stage !== 'form') return;
    const { records, draft } = mine;
    // The family has changed its mind, and the member came back here without going on from there.
    if (state.answers[COUNT.code] === 'no') return change('consent', COUNT.code);
    for (const page of PAGES) {
      const problems = problemsOn(page, state);
      if (Object.keys(problems).length > 0) return stopAt(page, problems, true);
    }
    const { atHome } = state;
    if (atHome === null || consentAt === null) return;
    // Read before the wait: when somebody signs in during it, no answer stands here any more.
    const final = {
      answers: finalAnswers(),
      persons: {},
      consent: { at: consentAt, notice_version: NOTICE_VERSION },
      flags: [],
      atHome,
    };
    // From here the button is off, so a second tap finds nothing to press.
    set({ stage: 'saving', trouble: null });
    timing.begin('save');
    const isWritten = await settle();
    if (form === mine && !isWritten) {
      timing.forget();
      return set({ stage: 'form' });
    }
    try {
      const { reference } = await records.save(draft.recordId, final);
      if (form !== mine) return;
      form = null;
      dropUnwritten();
      set({ ...CLOSED, stage: 'saved', reference });
    } catch (error) {
      if (form !== mine) return;
      timing.forget();
      set({ stage: 'form', trouble: { at: 'save', isFull: isFull(error) } });
    }
  }

  /** From Review to one question. The draft stays at Review: that is where it opens again. */
  function change(page: Page, code: string): void {
    // While it is being saved, an answer could only change under the tick.
    if (state.stage !== 'form') return;
    timing.begin('step');
    set({ page, problems: {}, look: { at: code }, isChanging: true });
  }

  async function close(): Promise<void> {
    const left = form;
    // What still cannot be written was told, and is not in the draft.
    await settle();
    if (form !== left) return;
    // Back ends a refused form as the button does. A phone that cannot erase it says so once.
    if (left !== null && state.answers[COUNT.code] === 'no' && state.trouble?.at !== 'decline') {
      return forget(left);
    }
    const isEmpty = state.atHome === null;
    form = null;
    unwritten.clear();
    if (state.stage !== 'closed') set(CLOSED);
    // An empty draft is no family. If it stays after all, it is opened again next time.
    if (left !== null && isEmpty) {
      await left.records.eraseEmptyDraft(left.draft.recordId).catch(() => undefined);
    }
  }

  return {
    timing,
    state: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    lowSpace() {
      try {
        const free = parts.freeBytes();
        return free < LOW_SPACE_BYTES ? free : null;
      } catch {
        // A phone that does not say how much is left still collects.
        return null;
      }
    },

    async start() {
      if (state.stage === 'opening' || form !== null) return;
      timing.begin('add_household');
      await open();
    },

    followMember() {
      if (form === null || form.records === parts.records()) return;
      dropUnwritten();
      form = null;
      set(CLOSED);
    },

    meetAt(atHome) {
      set({ atHome, problems: {} });
      keep('atHome', (records, draftId) => records.putProgress(draftId, { atHome }));
    },

    choose(code, option) {
      const isNew = !isGiven(state.answers[code]);
      setAnswer(code, option);
      if (code === COUNT.code && option === 'no') {
        // A refusal is not written down, and a yes from before does not stay. Next then erases all.
        keepAnswer(code, null);
        return;
      }
      if (consentAt === null) {
        const at = `${parts.clock.now().toISOString().slice(0, 19)}Z`;
        consentAt = at;
        keep('consentAt', (records, draftId) => records.putProgress(draftId, { consentAt: at }));
      }
      keepAnswer(code, option);
      if (!isNew) return;
      const questions = questionsOn(state.page);
      const later = questions.slice(questions.findIndex((one) => one.code === code) + 1);
      const following = later.find(
        (question) => isAsked(question, state.answers) && !isGiven(state.answers[question.code]),
      );
      if (following !== undefined) set({ look: { at: following.code } });
    },

    type(code, text) {
      setAnswer(code, text);
      clearTimeout(pauses.get(code));
      pauses.set(
        code,
        setTimeout(() => endPause(code), TYPING_PAUSE_MS),
      );
    },

    leaveField(code) {
      endPause(code);
      const question = ALL_QUESTIONS.find((one) => one.code === code);
      if (question === undefined || !isGiven(state.answers[code])) return;
      const problem = problemOf(question, state.answers);
      if (problem !== null) set({ problems: { ...state.problems, [code]: problem } });
    },

    choosePlace(place) {
      set({ place, problems: {} });
      if (place !== null) {
        keep('place', (records, draftId) => records.putPlace(draftId, place));
      }
    },

    async next() {
      if (form === null || state.stage !== 'form' || isMoving) return;
      const { page, place, isChanging } = state;
      const problems = problemsOn(page, state);
      if (Object.keys(problems).length > 0) return stopAt(page, problems, isChanging);
      isMoving = true;
      if (page === 'consent' && state.answers[COUNT.code] === 'no') {
        await forget(form);
      } else {
        // The remembered place counts from here: the member has seen it and went on.
        if (page === 'place' && place !== null) {
          keep('place', (records, draftId) => records.putPlace(draftId, place));
        }
        await moveTo(isChanging ? 'review' : (PAGES[PAGES.indexOf(page) + 1] ?? 'review'));
      }
      isMoving = false;
    },

    back() {
      const { stage, page, trouble, isChanging } = state;
      if (isMoving || stage === 'saving' || (stage === 'opening' && trouble === null)) return;
      if (trouble?.at === 'save') return set({ trouble: null });
      const before = isChanging ? 'review' : PAGES[PAGES.indexOf(page) - 1];
      if (stage !== 'form' || trouble !== null || before === undefined) return void close();
      isMoving = true;
      void moveTo(before).then(() => {
        isMoving = false;
      });
    },

    change,
    save,

    async tryAgain() {
      const { trouble } = state;
      if (trouble?.at === 'start') await open();
      else if (trouble?.at === 'save') await save();
      else if (trouble?.at === 'decline' && form !== null) await forget(form);
      else await settle();
    },

    close,
  };
}
