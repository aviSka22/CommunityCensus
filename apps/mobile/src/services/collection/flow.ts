import { isRefused, neighbours, problemsOn } from './checks';
import { createDeclining } from './consent';
import { createDesk } from './desk';
import { createLocating } from './locating';
import { createMembers } from './members';
import { createOpening } from './opening';
import type { Page } from './pages';
import { createWhere, keepPlace } from './place';
import { createAnswering } from './questions';
import { createReviewing } from './review';
import type { Collection, CollectionParts, QuestionAt, Trouble } from './types';

export { TYPING_PAUSE_MS } from './desk';

/** Below this the member is warned before a form opens. It never stops one (Part 8, "Space"). */
export const LOW_SPACE_BYTES = 50_000_000;

/** After these, Back leads to what stood there before: the list, the village, or the answers. */
const STAYS: readonly Trouble['at'][] = ['discard', 'decline', 'save'];

/**
 * One household from the first question to the tick. Every answer is in the draft as it is given,
 * and nothing goes on to the next page before it is.
 */
export function createCollection(parts: CollectionParts): Collection {
  const { timing, lookups } = parts;
  const desk = createDesk(parts);
  const { state, set, settle } = desk;
  const { follow: followRule, final, ...locating } = createLocating(desk);
  const { begin: beginWhere, readAgain, ...where } = createWhere(desk);
  const { isOpening, again: openAgain, ...opening } = createOpening(desk, beginWhere);
  const { ask: askVillage, turnBack, again: declineAgain, decline } = createDeclining(desk);
  const { afterChange, stopAt, pass, ...reviewing } = createReviewing(desk, final);

  async function moveTo(page: Page, look: QuestionAt | null, isChanging: boolean): Promise<void> {
    const { form } = desk;
    timing.begin('step');
    // A change leaves the draft at Review: that is where it opens again.
    const step = isChanging ? 'review' : page;
    desk.keep(async (records, draftId) => {
      await records.putProgress(draftId, { step });
      // The page changes with the draft: at once, or when it is tried again after trouble.
      if (desk.form === form) desk.enter(page, { look, isChanging });
    });
    if (!(await settle())) timing.forget();
  }

  async function close(): Promise<void> {
    const left = desk.form;
    // What still cannot be written was told, and is not in the draft.
    const isWritten = await settle();
    if (desk.form !== left) return;
    // The family said No, so the way out leads past the page for the village too, once: a member
    // who came back from there without confirming leaves the household unfinished.
    if (isWritten && isRefused(state()) && !desk.isTurnedBack) return askVillage();
    const isEmpty = state().atHome === null;
    // Nothing is open after Save or a decline, and what those said stays for the page that comes.
    if (state().stage !== 'closed') desk.leave();
    // An empty draft is no family. If it stays after all, it goes when the list is read.
    if (left !== null && isEmpty) {
      await left.records.eraseEmptyDraft(left.draftId).catch(() => undefined);
    }
  }

  return {
    timing,
    lookups,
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

    ...opening,
    ...where,
    ...locating,
    ...createAnswering(desk),
    ...createMembers(desk),
    ...reviewing,
    decline,

    async next(passed = []) {
      const { form } = desk;
      if (form === null || !desk.isOpen() || desk.isBusy()) return;
      pass(passed);
      const { page, isChanging } = state();
      const problems = problemsOn(page, state(), lookups);
      if (problems.length > 0) return stopAt(page, problems, isChanging);
      if (page === 'consent' && isRefused(state())) return askVillage();
      await desk.alone(async () => {
        // The remembered place counts from here: the member has seen it and went on. So does its
        // rule, which the server may have changed since the page was opened.
        if (page === 'place') {
          keepPlace(desk);
          followRule();
        }
        if (!isChanging) return moveTo(neighbours(page, state()).after, null, false);
        const { page: led, look } = afterChange();
        return moveTo(led, look, led !== 'review');
      });
    },

    back() {
      const { stage, page, trouble, isChanging, isAskedWhy } = state();
      if (desk.isBusy() || stage === 'saving' || isOpening()) return;
      if (isAskedWhy) return set({ isAskedWhy: false });
      if (trouble !== null && STAYS.includes(trouble.at)) return set({ trouble: null });
      if (stage === 'declining' && trouble === null) return turnBack();
      const before = isChanging ? 'review' : neighbours(page, state()).before;
      const isLast = stage !== 'form' || trouble !== null || before === null;
      void desk.alone(() => (isLast ? close() : moveTo(before, null, false)));
    },

    async tryAgain() {
      const at = state().trouble?.at;
      if (at === 'start' || at === 'drafts' || at === 'discard') await openAgain();
      else if (at === 'decline') await declineAgain();
      else if (at === 'save') await reviewing.save();
      else {
        await settle();
        await readAgain();
      }
    },

    close: () => desk.alone(close),
  };
}
