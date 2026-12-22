import { understands, usableVersion, type FormDefinition } from '@/services/form-engine';
import { remembered } from '@/services/places';
import type { Draft, Position } from '@/services/record-store/types';

import { isRefused, neighbours, problemsOn } from './checks';
import { forget } from './consent';
import { CLOSED, createDesk, isFull, type Desk } from './desk';
import { withHeadOnce } from './head-member';
import { createMembers } from './members';
import { isPage, PAGES, type Page } from './pages';
import { createWhere, keepPlace } from './place';
import { createAnswering } from './questions';
import { createReviewing } from './review';
import type { Collection, CollectionParts, CollectionRecords, QuestionAt } from './types';

export { TYPING_PAUSE_MS } from './desk';

/** Below this the member is warned before a form opens. It never stops one (Part 8, "Space"). */
export const LOW_SPACE_BYTES = 50_000_000;

/** Not even the first page was answered. */
const isUntouched = ({ atHome, answers, persons }: Draft): boolean =>
  atHome === null && persons.length === 0 && Object.keys(answers).length === 0;

/** The page of a draft, and the question on it that was answered last. */
function whereItStood({ page, person, code }: Position): Parameters<Desk['enter']> {
  if (!isPage(page)) return ['meeting', { stage: 'form' }];
  return [page, { stage: 'form', look: code === null ? null : { at: code, person } }];
}

/**
 * One household from the first question to the tick. Every answer is in the draft as it is given,
 * and nothing goes on to the next page before it is.
 */
export function createCollection(parts: CollectionParts): Collection {
  const { timing, clock, forms, lookups, random } = parts;
  const desk = createDesk(parts);
  const { state, set, settle } = desk;
  const { afterChange, stopAt, pass, ...reviewing } = createReviewing(desk);
  let isMoving = false;
  /** What was asked for last, for when it is tried again. */
  let wantsNew = false;
  /** Whose file it was asked of. What stands here is for that member alone. */
  let openedIn: CollectionRecords | null = null;
  const isOpening = () => state().stage === 'opening' && state().trouble === null;

  /** The version that a draft was begun on, or null where this build cannot draw it. */
  function definitionOf({ formVersion }: Draft): FormDefinition | null {
    const held = forms().get(formVersion)?.definition;
    return understands(held) ? held : null;
  }

  /** The unfinished form that is opened again: the newest one that can be drawn. */
  async function unfinishedIn(records: CollectionRecords) {
    const { versionNo } = usableVersion(forms(), clock.now());
    for (const draft of await records.listDrafts()) {
      const definition = definitionOf(draft);
      if (definition === null) continue;
      if (!isUntouched(draft) || draft.formVersion === versionNo) return { draft, definition };
      // The app ended when this one was only opened. The family is begun now, on the version of now.
      await records.eraseEmptyDraft(draft.recordId).catch(() => undefined);
    }
    return null;
  }
  async function newIn(records: CollectionRecords) {
    const { versionNo, definition } = usableVersion(forms(), clock.now());
    return { draft: await records.createDraft(versionNo, 'meeting'), definition };
  }

  async function open(): Promise<void> {
    set({ ...CLOSED, stage: 'opening' });
    const records = parts.records();
    openedIn = records;
    /** Another member has signed in while this one's file was read. */
    const isLeft = () => records !== parts.records();
    try {
      if (records === null) throw new Error('No store is open.');
      const { draft, definition } =
        (wantsNew ? null : await unfinishedIn(records)) ?? (await newIn(records));
      const { recordId: draftId, atHome, position, answers, persons, presets } = draft;
      const page = isPage(position.page) ? position.page : 'meeting';
      // It is offered up to its page. Behind that one a draft without a place has none: another one
      // was half chosen when the form was left.
      const isOffered = PAGES.indexOf(page) <= PAGES.indexOf('place');
      const place = draft.place ?? (isOffered ? await remembered(records) : null);
      const lastSubCommunity = await records.lastSubCommunity();
      if (isLeft()) return set(CLOSED);
      const headId = random.uuid();
      desk.form = { records, draftId, definition, headId };
      desk.consentAt = draft.consentAt;
      desk.show({ answers, persons, presets }, { definition, atHome, place, lastSubCommunity });
      desk.act(null, withHeadOnce(headId, desk.today()));
      desk.enter(...whereItStood(position));
      // The family said No, and that was cut off before the draft was erased.
      const { count_question: count } = definition.consent;
      if (page === 'review' && answers[count] !== 'yes') reviewing.change('consent', count);
    } catch (error) {
      timing.forget();
      set(isLeft() ? CLOSED : { trouble: { at: 'start', isFull: isFull(error) } });
    }
  }

  async function moveTo(page: Page, look: QuestionAt | null, isChanging: boolean): Promise<void> {
    const { form } = desk;
    timing.begin('step');
    // A change leaves the draft at Review: that is where it opens again.
    const step = isChanging ? 'review' : page;
    desk.keep((records, draftId) => records.putProgress(draftId, { step }));
    const isWritten = await settle();
    if (desk.form !== form) return;
    if (isWritten) desk.enter(page, { look, isChanging });
    else timing.forget();
  }

  /** Whoever taps again before the page has changed taps nothing. */
  async function moving(move: () => Promise<void>): Promise<void> {
    isMoving = true;
    try {
      await move();
    } finally {
      isMoving = false;
    }
  }

  async function close(): Promise<void> {
    const left = desk.form;
    // What still cannot be written was told, and is not in the draft.
    await settle();
    if (desk.form !== left) return;
    // Back does what the button does: the family said No, and nothing of it stays. A phone that
    // cannot erase says so once, and then lets the member leave.
    if (left !== null && isRefused(state()) && state().trouble?.at !== 'decline') {
      return forget(desk, left);
    }
    const isEmpty = state().atHome === null;
    // Nothing is open after a refusal, and what it said stays for the page that comes.
    if (state().stage !== 'closed') desk.leave();
    // An empty draft is no family. If it stays after all, it is opened again next time.
    if (left !== null && isEmpty) {
      await left.records.eraseEmptyDraft(left.draftId).catch(() => undefined);
    }
  }

  async function start(isNew: boolean): Promise<void> {
    if (state().stage === 'opening' || desk.form !== null) return;
    wantsNew = isNew;
    timing.begin('add_household');
    await open();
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

    start: () => start(false),
    addNext: () => start(true),
    followMember() {
      // A form that is being opened sees to it itself, when the file is read.
      if (!isOpening() && openedIn !== parts.records()) desk.leave();
    },

    ...createWhere(desk),
    ...createAnswering(desk),
    ...createMembers(desk),
    ...reviewing,

    async next(passed = []) {
      const { form } = desk;
      if (form === null || !desk.isOpen() || isMoving) return;
      pass(passed);
      const { page, place, isChanging } = state();
      const problems = problemsOn(page, state(), lookups);
      if (problems.length > 0) return stopAt(page, problems, isChanging);
      await moving(async () => {
        if (page === 'consent' && isRefused(state())) return forget(desk, form);
        // The remembered place counts from here: the member has seen it and went on.
        if (page === 'place' && place !== null) keepPlace(desk, place);
        if (!isChanging) return moveTo(neighbours(page, state()).after, null, false);
        const { page: led, look } = afterChange();
        return moveTo(led, look, led !== 'review');
      });
    },

    back() {
      const { stage, page, trouble, isChanging } = state();
      if (isMoving || stage === 'saving' || isOpening()) return;
      if (trouble?.at === 'save') return set({ trouble: null });
      const before = isChanging ? 'review' : neighbours(page, state()).before;
      if (stage !== 'form' || trouble !== null || before === null) return void close();
      void moving(() => moveTo(before, null, false));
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
