import type { RecordStore } from '@/services/record-store/store';
import { remembered } from '@/services/places';
import type { Clock } from '@/storage/ports';

import { forget, isRefused } from './consent';
import { createDesk, isFull } from './desk';
import { FORM_VERSION, isPage, PAGES } from './fixed-form';
import { problemsOn } from './hard-checks';
import { createWhere, keepPlace, type Where } from './place';
import { createAnswering, type Answering } from './questions';
import { createReviewing, type Reviewing } from './review';
import { CLOSED, type CollectionState } from './state';
import type { Timing } from '../timing';

export { TYPING_PAUSE_MS } from './desk';
export type { CollectionState, Trouble } from './state';

/** Below this the member is warned before a form opens. It never stops one (Part 8, "Space"). */
export const LOW_SPACE_BYTES = 50_000_000;

export interface CollectionParts {
  /** The households of who is signed in. */
  readonly records: () => RecordStore | null;
  readonly freeBytes: () => number;
  readonly clock: Clock;
  readonly timing: Timing;
}

export interface Collection extends Where, Answering, Reviewing {
  readonly state: () => CollectionState;
  readonly subscribe: (listener: () => void) => () => void;
  readonly timing: Timing;
  /** What is left on the phone, when that is little. */
  lowSpace(): number | null;
  /** Opens a new form, or the unfinished one at its page. */
  start(): Promise<void>;
  /** Told when somebody else may be signed in. The form of the member before is theirs alone. */
  followMember(): void;
  next(): Promise<void>;
  /** The page before. From the first one, and after trouble, the form is closed. */
  back(): void;
  /** After trouble. */
  tryAgain(): Promise<void>;
  /** The member leaves the form, or the screen after it. A draft stays if it holds a family. */
  close(): Promise<void>;
}

/** One household from the first question to the tick. Every answer is in the draft as it is given. */
export function createCollection(parts: CollectionParts): Collection {
  const { timing } = parts;
  const desk = createDesk(timing);
  const { state, set, settle, moveTo, stopAt } = desk;
  const reviewing = createReviewing(desk);
  let isMoving = false;

  async function open(): Promise<void> {
    set({ ...CLOSED, stage: 'opening' });
    const records = parts.records();
    /** Another member has signed in while this one's file was read. */
    const isLeft = () => records !== parts.records();
    try {
      if (records === null) throw new Error('No store is open.');
      const [unfinished] = await records.listDrafts();
      const draft = unfinished ?? (await records.createDraft(FORM_VERSION, PAGES[0]));
      const place = draft.place ?? (await remembered(records));
      if (isLeft()) return set(CLOSED);
      desk.form = { records, draft };
      desk.consentAt = draft.consentAt;
      const { atHome, answers, step } = draft;
      set({ stage: 'form', page: isPage(step) ? step : PAGES[0], atHome, answers, place });
    } catch (error) {
      timing.forget();
      set(isLeft() ? CLOSED : { trouble: { at: 'start', isFull: isFull(error) } });
    }
  }

  async function close(): Promise<void> {
    const left = desk.form;
    // What still cannot be written was told, and is not in the draft.
    await settle();
    if (desk.form !== left) return;
    // Back does what the button does: the family said No, and nothing of it stays. A phone that
    // cannot erase says so once, and then lets the member leave.
    if (left !== null && isRefused(desk) && state().trouble?.at !== 'decline') {
      return forget(desk, left);
    }
    const isEmpty = state().atHome === null;
    desk.form = null;
    desk.dropUnwritten();
    if (state().stage !== 'closed') set(CLOSED);
    // An empty draft is no family. If it stays after all, it is opened again next time.
    if (left !== null && isEmpty) {
      await left.records.eraseEmptyDraft(left.draft.recordId).catch(() => undefined);
    }
  }

  return {
    timing,
    state,
    subscribe: desk.subscribe,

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
      if (state().stage === 'opening' || desk.form !== null) return;
      timing.begin('add_household');
      await open();
    },

    followMember() {
      if (desk.form === null || desk.form.records === parts.records()) return;
      desk.dropUnwritten();
      desk.form = null;
      set(CLOSED);
    },

    ...createWhere(desk),
    ...createAnswering(desk, parts.clock),
    ...reviewing,

    async next() {
      if (desk.form === null || state().stage !== 'form' || isMoving) return;
      const { page, place, isChanging } = state();
      const problems = problemsOn(page, state());
      if (Object.keys(problems).length > 0) return stopAt(page, problems, isChanging);
      isMoving = true;
      if (page === 'consent' && isRefused(desk)) {
        await forget(desk, desk.form);
      } else {
        // The remembered place counts from here: the member has seen it and went on.
        if (page === 'place' && place !== null) keepPlace(desk, place);
        await moveTo(isChanging ? 'review' : (PAGES[PAGES.indexOf(page) + 1] ?? 'review'));
      }
      isMoving = false;
    },

    back() {
      const { stage, page, trouble, isChanging } = state();
      if (isMoving || stage === 'saving' || (stage === 'opening' && trouble === null)) return;
      if (trouble?.at === 'save') return set({ trouble: null });
      const before = isChanging ? 'review' : PAGES[PAGES.indexOf(page) - 1];
      if (stage !== 'form' || trouble !== null || before === undefined) return void close();
      isMoving = true;
      void moveTo(before).then(() => {
        isMoving = false;
      });
    },

    async tryAgain() {
      const { trouble } = state();
      if (trouble?.at === 'start') await open();
      else if (trouble?.at === 'save') await reviewing.save();
      else if (trouble?.at === 'decline' && desk.form !== null) await forget(desk, desk.form);
      else await settle();
    },

    close,
  };
}
