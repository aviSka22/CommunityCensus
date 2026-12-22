import { dayInIndia, type FormDefinition } from '@/services/form-engine';
import { RecordStoreError } from '@/services/record-store/trouble';
import type { DraftContent } from '@/services/record-store/types';

import type { Act } from './acts';
import { problemsOn } from './checks';
import type { Page } from './pages';
import { givenOf, presetRespondent } from './people';
import type { CollectionParts, CollectionRecords, CollectionState } from './types';

/** A typed answer is written down this long after the last key, or when its field is left. */
export const TYPING_PAUSE_MS = 1000;
/** The erasing of a declined draft, among what waits to be written. */
const DECLINE = 'decline';

export const CLOSED: CollectionState = {
  stage: 'closed',
  page: 'meeting',
  definition: null,
  today: '',
  atHome: null,
  place: null,
  answers: {},
  persons: [],
  openCard: null,
  look: null,
  problems: [],
  soft: [],
  passed: [],
  lastSubCommunity: null,
  isChanging: false,
  trouble: null,
  isDeclined: false,
  saved: null,
};

/** One question of the household, or of a person, among what waits to be written. */
export const keyOf = (code: string, person: string | null): string => `${person ?? ''} ${code}`;

export interface Form {
  readonly records: CollectionRecords;
  readonly draftId: string;
  readonly definition: FormDefinition;
  /** Of the person whom the first letter of the head's name makes. One for each form. */
  readonly headId: string;
}

type Write = (records: CollectionRecords, draftId: string) => Promise<void>;

/** What the pages of the form share: what stands on the screen, and what is not written down yet. */
export interface Desk {
  readonly parts: CollectionParts;
  /** Null while no form is open. */
  form: Form | null;
  /** The time of the first answer to the notice. */
  consentAt: string | null;
  state(): CollectionState;
  set(change: Partial<CollectionState>): void;
  subscribe(listener: () => void): () => void;
  /** The answers and the people as the draft holds them. */
  content(): DraftContent;
  /** What an act makes of them, on the screen alone. */
  show(content: DraftContent, change?: Partial<CollectionState>): void;
  /** The day in India, which also moves on while a form is open. */
  today(): string;
  /** Written down as soon as all that came before it is. Only the newest of each `what` is. */
  keep(what: string, write: Write): void;
  /**
   * Shown at once, and written down at once, with what was still being typed: `kept`, where the
   * storage is told something else. An act that gives back what it was given is not written.
   */
  act(what: string, act: Act, kept?: Act): void;
  /** Shown at once, and written down after the pause, or when the pause is ended. */
  type(what: string, act: Act): void;
  endPause(what: string): void;
  /** What is still being typed is an answer too, before anything is decided on the answers. */
  settle(): Promise<boolean>;
  /** Closes the form. What is not on the storage yet is not waited for any more. */
  leave(change?: Partial<CollectionState>): void;
  /** Erases the draft of a family that does not agree. False when that could not be done yet. */
  forget(form: Form): Promise<boolean>;
  /** Shows a page: at its beginning, or at the question that `change` looks at. */
  enter(page: Page, change?: Partial<CollectionState>): void;
}

export const isFull = (error: unknown): boolean =>
  error instanceof RecordStoreError && error.trouble === 'storage_full';

export function createDesk(parts: CollectionParts): Desk {
  const listeners = new Set<() => void>();
  let state = CLOSED;
  let content: DraftContent = { answers: {}, persons: [] };
  /** What is not on the storage yet, by what it is, so that only the newest of each is written. */
  const unwritten = new Map<string, () => Promise<void>>();
  let writing: Promise<boolean> = Promise.resolve(true);
  const pauses = new Map<string, { readonly timer: ReturnType<typeof setTimeout>; act: Act }>();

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
          // Dropped meanwhile: the form is saved or gone, and nobody waits for this any more.
          if (!unwritten.has(what)) return true;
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

  const endPauses = () => [...pauses.keys()].forEach((what) => desk.endPause(what));
  function dropUnwritten(): void {
    for (const { timer } of pauses.values()) clearTimeout(timer);
    pauses.clear();
    unwritten.clear();
  }

  /** An answer takes the problem of its own question away, and whoever goes takes theirs. */
  function showAct(what: string, changed: DraftContent): void {
    const isHere = (id: string | null) =>
      id === null || changed.persons.some((one) => one.id === id);
    const problems = state.problems.filter(
      ({ question, person }) => keyOf(question, person) !== what && isHere(person),
    );
    desk.show(changed, { problems });
  }

  const desk: Desk = {
    parts,
    form: null,
    consentAt: null,
    state: () => state,
    set,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    content: () => content,
    today: () => dayInIndia(parts.clock.now()),
    show(now, change = {}) {
      content = now;
      const today = desk.today();
      set({ ...givenOf(content, today), today, ...change });
    },

    keep(what, write) {
      if (desk.form === null) return;
      const { records, draftId } = desk.form;
      // Behind all that came before it: the storage gets the acts in the order they were done in.
      unwritten.delete(what);
      unwritten.set(what, () => write(records, draftId));
      void writeDown();
    },
    act(what, act, kept = act) {
      const changed = act(content);
      if (changed === content) return;
      endPauses();
      showAct(what, changed);
      desk.keep(what, (records, draftId) => records.updateDraft(draftId, kept));
    },
    type(what, act) {
      showAct(what, act(content));
      clearTimeout(pauses.get(what)?.timer);
      pauses.set(what, { act, timer: setTimeout(() => desk.endPause(what), TYPING_PAUSE_MS) });
    },
    endPause(what) {
      const pause = pauses.get(what);
      if (pause === undefined) return;
      clearTimeout(pause.timer);
      pauses.delete(what);
      desk.keep(what, (records, draftId) => records.updateDraft(draftId, pause.act));
    },
    settle() {
      endPauses();
      return writeDown();
    },
    leave(change = {}) {
      desk.form = null;
      dropUnwritten();
      set({ ...CLOSED, ...change });
    },
    forget({ records, draftId }) {
      dropUnwritten();
      unwritten.set(DECLINE, () => records.forgetDeclined(draftId));
      return writeDown();
    },

    enter(page, change = {}) {
      if (page === 'respondent') desk.act(keyOf(page, null), presetRespondent(desk.today()));
      const look = change.look ?? null;
      const [unfinished] = page === 'members' ? problemsOn(page, state, parts.lookups) : [];
      const openCard = page === 'members' ? (look?.person ?? unfinished?.person ?? null) : null;
      desk.show(content, { page, problems: [], soft: [], look, openCard, ...change });
    },
  };
  return desk;
}
