import type { SoftProblem } from '@/services/form-engine';

import { isRefused, neighbours, problemsOn } from './checks';
import { createDeclining } from './consent';
import { createDesk } from './desk';
import { createDuplicates } from './duplicates';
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
  const { timing } = parts;
  const desk = createDesk(parts);
  const { state, set, settle } = desk;
  const { follow: followRule, final, ...locating } = createLocating(desk);
  const { begin: beginWhere, readAgain, ...where } = createWhere(desk);
  const { isOpening, again: openAgain, showDrafts, ...opening } = createOpening(desk, beginWhere);
  const { ask: askVillage, turnBack, again: declineAgain, decline } = createDeclining(desk);
  const { afterChange, stopAt, pass, ...reviewing } = createReviewing(desk, final, (asked) =>
    duplicates.stops(asked),
  );
  const duplicates = createDuplicates(desk, pass);

  /** A tap that leads to another page, and is timed from here on. */
  const onward = (lead: () => Promise<void>): Promise<void> =>
    desk.alone(async () => {
      timing.begin('step');
      await lead();
    });

  async function moveTo(page: Page, look: QuestionAt | null, isChanging: boolean): Promise<void> {
    const { form } = desk;
    // A change leaves the draft at Review: that is where it opens again.
    const step = isChanging ? 'review' : page;
    desk.keep(async (records, draftId) => {
      await records.putProgress(draftId, { step });
      // The page changes with the draft: at once, or when it is tried again after trouble.
      if (desk.form === form) desk.enter(page, { stage: 'form', look, isChanging, alike: null });
    });
    if (!(await settle())) timing.forget();
  }

  async function next(passed: readonly SoftProblem[] = []): Promise<void> {
    if (!desk.isOpen() || desk.isBusy()) return;
    pass(passed);
    const { page, isChanging } = state();
    const problems = problemsOn(page, state());
    if (problems.length > 0) return stopAt(page, problems, isChanging);
    if (page === 'consent' && isRefused(state())) return askVillage();
    const answer = page === 'household' ? duplicates.answer() : null;
    if (answer !== null) {
      // The member can type on meanwhile, or go to another page, where nobody waits any more.
      set({ isAsking: true });
      await answer;
      if (!state().isAsking) return;
      set({ isAsking: false });
      return next();
    }
    await onward(async () => {
      // The remembered place counts from here: the member has seen it and went on. So does its
      // rule, which the server may have changed since the page was opened.
      if (page === 'place') {
        keepPlace(desk);
        followRule();
      }
      if (page === 'household' && (await duplicates.stops('next'))) return timing.forget();
      await goOn();
    });
  }

  /** From a page on which nothing is wrong any more. */
  function goOn(): Promise<void> {
    const { page, isChanging } = state();
    if (!isChanging) return moveTo(neighbours(page, state()).after, null, false);
    const { page: led, look } = afterChange();
    return moveTo(led, look, led !== 'review');
  }

  async function discardDuplicate(): Promise<void> {
    await desk.alone(async () => {
      const became = await duplicates.discard();
      if (became === 'gone') desk.leave();
      if (became === 'gone_for_draft') await showDrafts();
    });
  }

  async function close(): Promise<void> {
    const left = desk.form;
    // What still cannot be written was told, and is not in the draft.
    const isWritten = await settle();
    if (desk.form !== left) return;
    // The family said No, so the way out leads past the page for the village too, once: a member
    // who came back from there without confirming leaves the household unfinished.
    if (isWritten && isRefused(state()) && !desk.isTurnedBack) return askVillage();
    if (left !== null && left.baseRev > 0 && isWritten) {
      // Whoever has only looked does not hold the household back. What cannot be taken back now
      // stays in the list, as any other change does.
      await left.records.eraseEmptyChange(left.draftId).catch(() => undefined);
      if (desk.form !== left) return;
    }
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
    ...createAnswering(desk, duplicates.ask),
    ...createMembers(desk),
    ...reviewing,
    decline,

    next,

    async passDuplicate() {
      if (desk.isBusy()) return;
      const asked = duplicates.pass();
      if (asked === 'next') await onward(goOn);
      if (asked === 'save') {
        duplicates.turnBack();
        await reviewing.save();
      }
    },
    discardDuplicate,

    back() {
      const { stage, page, trouble, isChanging, isAskedWhy } = state();
      if (desk.isBusy() || stage === 'saving' || isOpening()) return;
      if (isAskedWhy) return set({ isAskedWhy: false });
      if (trouble !== null && STAYS.includes(trouble.at)) return set({ trouble: null });
      if (stage === 'duplicate' && trouble === null) return duplicates.turnBack();
      if (stage === 'declining' && trouble === null) return turnBack();
      // The change of a saved household begins on Review, from which every answer can be reached.
      const isFirst = desk.form !== null && desk.form.baseRev > 0;
      const before = isChanging ? 'review' : isFirst ? null : neighbours(page, state()).before;
      const isLast = stage !== 'form' || trouble !== null || before === null;
      void (isLast ? desk.alone(close) : onward(() => moveTo(before, null, false)));
    },

    async tryAgain() {
      const { stage, trouble } = state();
      const at = trouble?.at;
      if (at === 'discard' && stage === 'duplicate') await discardDuplicate();
      else if (at === 'start' || at === 'drafts' || at === 'discard') await openAgain();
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
