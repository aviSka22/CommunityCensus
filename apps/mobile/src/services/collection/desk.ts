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

/** One question of the household, or of a person. */
export const keyOf = (code: string, person: string | null): string => `${person ?? ''} ${code}`;

export interface Form {
  readonly records: CollectionRecords;
  readonly draftId: string;
  readonly definition: FormDefinition;
  /** Of the person whom the first letter of the head's name makes. One for each form. */
  readonly headId: string;
}

type Write = (records: CollectionRecords, draftId: string) => Promise<void>;

interface Waiting {
  readonly write: () => Promise<void>;
  /** What did not work where it fails. */
  readonly at: 'answer' | 'decline';
}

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
  /** The member can answer: not while Save runs, nor once the draft of a refusal is to go. */
  isOpen(): boolean;
  /** The answers and the people as the draft holds them. */
  content(): DraftContent;
  /** What an act makes of them, on the screen alone. */
  show(content: DraftContent, change?: Partial<CollectionState>): void;
  /** The day in India, which also moves on while a form is open. */
  today(): string;
  /** Written down as soon as all that came before it is. */
  keep(write: Write): void;
  /**
   * Shown at once, and written down at once, after what was still being typed: `kept`, where the
   * storage is told something else. An act that gives back what it was given is not written.
   * `what` is the question that it answers.
   */
  act(what: string, act: Act, kept?: Act): void;
  /** Shown at once, and written down after the pause, or when the member goes on. */
  type(what: string, act: Act): void;
  /** The field was left. */
  endTyping(what: string): void;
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
  /**
   * What is not on the storage yet, in the order in which it was done. None is left out for a newer
   * one: so what the storage holds in the end is what stands on the screen, whatever was done.
   */
  let waiting: Waiting[] = [];
  let writing: Promise<boolean> = Promise.resolve(true);
  /** The family does not agree: nothing more is answered or written until the form is closed. */
  let isForgetting = false;
  /** The text that is being typed, in one field at a time: all its letters since the last pause. */
  let typing: {
    readonly what: string;
    readonly act: Act;
    readonly timer: ReturnType<typeof setTimeout>;
  } | null = null;

  function set(change: Partial<CollectionState>): void {
    state = { ...state, ...change };
    listeners.forEach((listener) => listener());
  }

  /** Everything that waits, in its order. False when it could not be written; it then still waits. */
  function writeDown(): Promise<boolean> {
    writing = writing.then(async () => {
      for (let first = waiting[0]; first !== undefined; first = waiting[0]) {
        try {
          await first.write();
        } catch (error) {
          // Dropped meanwhile: it is no trouble of whoever is here now.
          if (waiting[0] !== first) continue;
          set({ trouble: { at: first.at, isFull: isFull(error) } });
          return false;
        }
        if (waiting[0] === first) waiting.shift();
      }
      if (state.trouble?.at === 'answer') set({ trouble: null });
      return true;
    });
    return writing;
  }

  function stopTyping(): Act | undefined {
    clearTimeout(typing?.timer);
    const act = typing?.act;
    typing = null;
    return act;
  }
  function endTyping(): void {
    const act = stopTyping();
    if (act !== undefined) desk.keep((records, draftId) => records.updateDraft(draftId, act));
  }
  function dropUnwritten(): void {
    stopTyping();
    waiting = [];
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
    isOpen: () => state.stage === 'form' && !isForgetting,
    content: () => content,
    today: () => dayInIndia(parts.clock.now()),
    show(now, change = {}) {
      const today = desk.today();
      const isNew = now !== content || today !== state.today;
      content = now;
      // What has not changed stays the same object, so that a page need not draw it again.
      set({ ...(isNew ? givenOf(content, today) : {}), today, ...change });
    },

    keep(write) {
      if (desk.form === null || isForgetting) return;
      const { records, draftId } = desk.form;
      // What is still being typed came before it, also where the form goes on to another page.
      endTyping();
      waiting.push({ write: () => write(records, draftId), at: 'answer' });
      void writeDown();
    },
    act(what, act, kept = act) {
      const changed = act(content);
      if (changed === content) return;
      showAct(what, changed);
      desk.keep((records, draftId) => records.updateDraft(draftId, kept));
    },
    type(what, act) {
      if (typing?.what !== what) endTyping();
      showAct(what, act(content));
      const before = stopTyping();
      typing = {
        what,
        act: before === undefined ? act : (given) => act(before(given)),
        timer: setTimeout(endTyping, TYPING_PAUSE_MS),
      };
    },
    endTyping(what) {
      if (typing?.what === what) endTyping();
    },
    settle() {
      endTyping();
      return writeDown();
    },
    leave(change = {}) {
      desk.form = null;
      isForgetting = false;
      dropUnwritten();
      set({ ...CLOSED, ...change });
    },
    forget({ records, draftId }) {
      isForgetting = true;
      dropUnwritten();
      waiting.push({ write: () => records.forgetDeclined(draftId), at: 'decline' });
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
