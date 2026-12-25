import { dayInIndia, type FormDefinition } from '@/services/form-engine';
import { RecordStoreError } from '@/services/record-store/trouble';
import type { DraftContent, Position } from '@/services/record-store/types';

import type { Act } from './acts';
import { problemsOn } from './checks';
import type { Page } from './pages';
import { givenOf, presetRespondent } from './people';
import type { CollectionParts, CollectionRecords, CollectionState, QuestionAt } from './types';

/** A typed answer is written down this long after the last key, or when its field is left. */
export const TYPING_PAUSE_MS = 1000;

export const CLOSED: CollectionState = {
  stage: 'closed',
  drafts: [],
  page: 'meeting',
  definition: null,
  today: '',
  atHome: null,
  place: null,
  isPlaceUnread: false,
  isPlaceGone: false,
  location: null,
  isAskedWhy: false,
  onlineCheck: null,
  isAsking: false,
  mobileOnPhone: null,
  alike: null,
  answers: {},
  persons: [],
  openCard: null,
  look: null,
  problems: [],
  soft: [],
  passed: [],
  lastSubCommunity: null,
  isChanging: false,
  isOfSaved: false,
  trouble: null,
  isDeclined: false,
  saved: null,
};

/** One question of the household, or of a person. */
export const keyOf = (code: string, person: string | null): string => `${person ?? ''} ${code}`;

export interface Form {
  readonly records: CollectionRecords;
  readonly draftId: string;
  /** 0 for a household that was never saved, or the revision that is being changed (S16). */
  readonly baseRev: number;
  readonly definition: FormDefinition;
  /** Of the person whom the first letter of the head's name makes. One for each form. */
  readonly headId: string;
}

type Write = (records: CollectionRecords, draftId: string) => Promise<void>;

const NOTHING: DraftContent = { answers: {}, persons: [] };

/** What the pages of the form share: what stands on the screen, and what is not written down yet. */
export interface Desk {
  readonly parts: CollectionParts;
  /** Null while no form is open. */
  form: Form | null;
  /** The time of the first answer to the notice. */
  consentAt: string | null;
  /** The village was asked for the No that stands, and the member came back without confirming it. */
  isTurnedBack: boolean;
  state(): CollectionState;
  set(change: Partial<CollectionState>): void;
  subscribe(listener: () => void): () => void;
  /** The member can answer: not while Save runs, nor while the village of a refusal is asked. */
  isOpen(): boolean;
  /**
   * One thing at a time: whoever taps again before it is done taps nothing. Closing the form ends
   * it too, so that nobody waits for what the member before has begun.
   */
  alone(does: () => Promise<void>): Promise<void>;
  isBusy(): boolean;
  /** The answers and the people as the draft holds them. */
  content(): DraftContent;
  /** What an act makes of them, on the screen alone. */
  show(content: DraftContent, change?: Partial<CollectionState>): void;
  /** The day in India, which also moves on while a form is open. */
  today(): string;
  /** Written down as soon as all that came before it is, also what was still being typed. */
  keep(write: Write): void;
  /**
   * Shown at once, and written down at once, after what was still being typed: `kept`, where the
   * storage is told something else. An act that gives back what it was given is not written.
   * The draft then stands at the question that was answered, and stays where it stood for null.
   */
  act(question: QuestionAt | null, act: Act, kept?: Act): void;
  /** Shown at once, and written down after the pause, or when the member goes on. */
  type(question: QuestionAt, act: Act): void;
  /** The field was left. */
  endTyping(question: QuestionAt): void;
  /** What is still being typed is an answer too, before anything is decided on the answers. */
  settle(): Promise<boolean>;
  /** Closes the form, and holds no word of it. What is not written yet is not waited for. */
  leave(change?: Partial<CollectionState>): void;
  /** Shows a page: at its beginning, or at the question that `change` looks at. */
  enter(page: Page, change?: Partial<CollectionState>): void;
}

export const isFull = (error: unknown): boolean =>
  error instanceof RecordStoreError && error.trouble === 'storage_full';

export function createDesk(parts: CollectionParts): Desk {
  const listeners = new Set<() => void>();
  let state = CLOSED;
  let content = NOTHING;
  /**
   * What is not on the storage yet, in the order in which it was done. None is left out for a newer
   * one: so what the storage holds in the end is what stands on the screen, whatever was done.
   */
  let waiting: (() => Promise<void>)[] = [];
  let writing: Promise<boolean> = Promise.resolve(true);
  /** What is under way, one object for each. */
  let underWay: object | null = null;
  /** The text that is being typed, in one field at a time: all its letters since the last pause. */
  let typing: {
    readonly what: string;
    readonly at: Position;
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
          await first();
        } catch (error) {
          // Dropped meanwhile: it is no trouble of whoever is here now.
          if (waiting[0] !== first) continue;
          set({ trouble: { at: 'answer', isFull: isFull(error) } });
          return false;
        }
        if (waiting[0] === first) waiting.shift();
      }
      if (state.trouble?.at === 'answer') set({ trouble: null });
      return true;
    });
    return writing;
  }

  /** Where the draft opens again. A change leaves it at Review. */
  const pageNow = (): Page => (state.isChanging ? 'review' : state.page);
  const standingAt = ({ at: code, person }: QuestionAt): Position => ({
    page: pageNow(),
    person,
    code,
  });

  /** On a full phone a Next can wait before it, and leads on first: the draft stays with that. */
  const keepAct = (act: Act, at?: Position): void =>
    desk.keep((records, draftId) =>
      records.updateDraft(draftId, act, at?.page === pageNow() ? at : undefined),
    );

  function stopTyping() {
    const stopped = typing;
    clearTimeout(stopped?.timer);
    typing = null;
    return stopped;
  }
  function endTyping(): void {
    const typed = stopTyping();
    if (typed !== null) keepAct(typed.act, typed.at);
  }

  /** An answer takes the problem of its own question away, and whoever goes takes theirs. */
  function showAct(what: string | null, changed: DraftContent): void {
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
    isTurnedBack: false,
    state: () => state,
    set,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    isOpen: () => state.stage === 'form',
    async alone(does) {
      if (underWay !== null) return;
      const own = {};
      underWay = own;
      try {
        await does();
      } finally {
        if (underWay === own) underWay = null;
      }
    },
    isBusy: () => underWay !== null,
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
      // Of a family that does not agree nothing more is written.
      if (desk.form === null || state.stage === 'declining') return;
      const { records, draftId } = desk.form;
      // What is still being typed came before it, also where the form goes on to another page.
      endTyping();
      waiting.push(() => write(records, draftId));
      void writeDown();
    },
    act(question, act, kept = act) {
      const changed = act(content);
      if (changed === content) return;
      showAct(question && keyOf(question.at, question.person), changed);
      keepAct(kept, question === null ? undefined : standingAt(question));
    },
    type(question, act) {
      const what = keyOf(question.at, question.person);
      if (typing?.what !== what) endTyping();
      showAct(what, act(content));
      const before = stopTyping();
      typing = {
        what,
        at: standingAt(question),
        act: before === null ? act : (given) => act(before.act(given)),
        timer: setTimeout(endTyping, TYPING_PAUSE_MS),
      };
    },
    endTyping({ at, person }) {
      if (typing?.what === keyOf(at, person)) endTyping();
    },
    settle() {
      endTyping();
      return writeDown();
    },
    leave(change = {}) {
      desk.form = null;
      desk.consentAt = null;
      desk.isTurnedBack = false;
      content = NOTHING;
      stopTyping();
      waiting = [];
      underWay = null;
      set({ ...CLOSED, ...change });
    },

    enter(page, change = {}) {
      if (page === 'respondent') desk.act(null, presetRespondent(desk.today()));
      const look = change.look ?? null;
      const [unfinished] = page === 'members' ? problemsOn(page, state) : [];
      const openCard = page === 'members' ? (look?.person ?? unfinished?.person ?? null) : null;
      const begun = { page, problems: [], soft: [], look, openCard, isAsking: false };
      desk.show(content, { ...begun, ...change });
    },
  };
  return desk;
}
