import { RecordStoreError, type RecordStore } from '@/services/record-store/store';
import type { Answer, Draft } from '@/services/record-store/types';

import type { Page } from './fixed-form';
import type { Problems } from './hard-checks';
import { CLOSED, type CollectionState } from './state';
import type { Timing } from '../timing';

/** A typed answer is written down this long after the last key, or when its field is left. */
export const TYPING_PAUSE_MS = 1000;
/** The erasing of a declined draft, among what waits to be written. */
const DECLINE = 'decline';

export interface Form {
  readonly records: RecordStore;
  readonly draft: Draft;
}

/** What the pages of the form share: what stands on the screen, and what is not written down yet. */
export interface Desk {
  /**
   * Null while no form is open. After a wait it can be the form of somebody else. What was under
   * way then says nothing here.
   */
  form: Form | null;
  /** The time of the first answer to the notice. */
  consentAt: string | null;
  readonly timing: Timing;
  state(): CollectionState;
  set(change: Partial<CollectionState>): void;
  subscribe(listener: () => void): () => void;
  /** Written down as soon as what came before it is. Only the newest of each `what` is. */
  keep(what: string, write: (records: RecordStore, draftId: string) => Promise<void>): void;
  keepAnswer(code: string, answer: Answer): void;
  /** The answer is being typed, and is kept after the pause or when the pause is ended. */
  pause(code: string): void;
  endPause(code: string): void;
  /** What is still being typed is an answer too, before anything is decided on the answers. */
  settle(): Promise<boolean>;
  dropUnwritten(): void;
  /** Erases the draft of a family that does not agree. False when that could not be done yet. */
  forget(form: Form): Promise<boolean>;
  /** Moves to a page once its place in the form is written down with the answers before it. */
  moveTo(page: Page): Promise<void>;
  stopAt(page: Page, problems: Problems, isChanging: boolean): void;
}

export const isFull = (error: unknown): boolean =>
  error instanceof RecordStoreError && error.trouble === 'storage_full';

export function createDesk(timing: Timing): Desk {
  const listeners = new Set<() => void>();
  let state = CLOSED;
  /** What is not on the storage yet, by what it is, so that only the newest of each is written. */
  const unwritten = new Map<string, () => Promise<void>>();
  let writing: Promise<boolean> = Promise.resolve(true);
  const pauses = new Map<string, ReturnType<typeof setTimeout>>();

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

  const desk: Desk = {
    form: null,
    consentAt: null,
    timing,
    state: () => state,
    set,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    keep(what, write) {
      if (desk.form === null) return;
      const { records, draft } = desk.form;
      unwritten.set(what, () => write(records, draft.recordId));
      void writeDown();
    },
    keepAnswer: (code, answer) =>
      desk.keep(code, (records, draftId) => records.putAnswer(draftId, null, code, answer)),

    pause(code) {
      clearTimeout(pauses.get(code));
      pauses.set(
        code,
        setTimeout(() => desk.endPause(code), TYPING_PAUSE_MS),
      );
    },
    endPause(code) {
      clearTimeout(pauses.get(code));
      if (pauses.delete(code)) desk.keepAnswer(code, state.answers[code] ?? null);
    },
    settle() {
      for (const code of [...pauses.keys()]) desk.endPause(code);
      return writeDown();
    },
    dropUnwritten() {
      for (const pause of pauses.values()) clearTimeout(pause);
      pauses.clear();
      unwritten.clear();
    },
    forget({ records, draft }) {
      desk.dropUnwritten();
      unwritten.set(DECLINE, () => records.forgetDeclined(draft.recordId));
      return writeDown();
    },

    async moveTo(page) {
      const mine = desk.form;
      timing.begin('step');
      desk.keep('page', (records, draftId) => records.putProgress(draftId, { step: page }));
      const isWritten = await desk.settle();
      if (desk.form !== mine) return;
      if (isWritten) set({ page, problems: {}, look: null, isChanging: false });
      else timing.forget();
    },
    stopAt(page, problems, isChanging) {
      const [first] = Object.keys(problems);
      set({ page, problems, isChanging, look: first === undefined ? null : { at: first } });
    },
  };
  return desk;
}
