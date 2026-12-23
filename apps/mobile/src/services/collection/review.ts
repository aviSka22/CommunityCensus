import { countHouseholds } from '@/services/entries/count';
import {
  finalAnswers,
  notPassed,
  type HardProblem,
  type SoftProblem,
} from '@/services/form-engine';
import { RecordStoreError } from '@/services/record-store/trouble';
import type { FinalAnswers, WhyNone } from '@/services/record-store/types';

import { isEmpty } from './acts';
import { askedOn, isRefused, missing, problemsOn, softIn } from './checks';
import { isFull, keyOf, type Desk } from './desk';
import type { Duplicates } from './duplicates';
import type { Locating } from './locating';
import { PAGES, type Page } from './pages';
import { notePlace } from './place';
import type { Collection, CollectionRecords, CollectionState, QuestionAt } from './types';

/** The last page: from it to one question, and to the household that is saved for good. */
export interface Reviewing extends Pick<Collection, 'change' | 'save'> {
  /** Keeps the member on a page, or leads back to it, at the first of its problems. */
  stopAt(page: Page, problems: readonly HardProblem[], isChanging: boolean): void;
  /** Where the member goes from a change: to what is asked or wrong now because of it, or back. */
  afterChange(): { readonly page: Page; readonly look: QuestionAt | null };
  /** What the member has passed is not asked about again, as long as its answers stand. */
  pass(problems: readonly SoftProblem[]): void;
}

/** What Home says too. The household that was just saved is safe, also where nothing was counted. */
const countOwn = (records: CollectionRecords, kept: number): Promise<number | null> =>
  countHouseholds(records, kept).then(
    ({ all }) => all,
    () => null,
  );

/** The store saves no household without the yes of the family, whatever the checks here let through. */
const isConsentMissing = (error: unknown): boolean =>
  error instanceof RecordStoreError && error.trouble === 'consent_missing';

const answerAt = ({ answers, persons }: CollectionState, { at, person }: QuestionAt) =>
  (person === null ? answers : persons.find(({ id }) => id === person)?.answers)?.[at];

export function createReviewing(
  desk: Desk,
  locationOf: Locating['final'],
  /** Whether another page asks about a possible duplicate first. */
  stops: Duplicates['stops'],
): Reviewing {
  const { set, state } = desk;
  const { timing } = desk.parts;
  /** What was asked when the change began, and what the member has been led to since. */
  let seen = new Set<string>();
  const asSeen = (page: Page): void =>
    askedOn(page, state()).forEach(({ at, person }) => seen.add(keyOf(at, person)));

  function beginChange(): void {
    seen = new Set();
    PAGES.forEach(asSeen);
  }

  const reviewing: Reviewing = {
    /** The draft stays at Review: that is where it opens again. */
    change(page, code, person = null) {
      // A row of Review can still be tapped while Save is under way.
      if (!desk.isOpen()) return;
      timing.begin('step');
      beginChange();
      desk.enter(page, { look: { at: code, person }, isChanging: true });
    },

    stopAt(page, problems, isChanging) {
      const [first] = problems;
      if (isChanging && !state().isChanging) beginChange();
      const look = first === undefined ? null : { at: first.question, person: first.person };
      desk.enter(page, { problems, look, isChanging });
    },

    afterChange() {
      asSeen(state().page);
      for (const page of PAGES) {
        const [problem] = problemsOn(page, state());
        const isNew = (one: QuestionAt) =>
          !seen.has(keyOf(one.at, one.person)) && isEmpty(answerAt(state(), one));
        const look =
          problem === undefined
            ? askedOn(page, state()).find(isNew)
            : { at: problem.question, person: problem.person };
        if (look !== undefined) return { page, look };
      }
      return { page: 'review', look: null };
    },

    pass(problems) {
      const { passed } = state();
      const more = notPassed(problems, passed);
      if (more.length > 0) set({ passed: [...passed, ...more] });
    },

    async save(passed = [], why) {
      if (!desk.isOpen()) return;
      timing.begin('save');
      reviewing.pass(passed);
      await saveIt(why);
      // Something was asked first, or went wrong.
      if (state().stage !== 'saved') timing.forget();
    },
  };

  async function saveIt(why?: WhyNone): Promise<void> {
    const { form, consentAt } = desk;
    if (form === null) return;
    const { records, draftId, definition } = form;
    // It may be another day than at the last answer.
    desk.show(desk.content(), { soft: [], isAskedWhy: false });
    const { count_question: count, notice_version } = definition.consent;
    const { atHome } = state();
    for (const page of PAGES) {
      const problems = problemsOn(page, state());
      if (problems.length > 0) return reviewing.stopAt(page, problems, page !== 'review');
    }
    // The family has changed its mind, and the member came back here without going on from there.
    if (isRefused(state()) || atHome === null || consentAt === null) {
      return reviewing.change('consent', count);
    }
    // Nothing is waited for where nothing is to be asked: whoever signs in at this moment finds a
    // household that is being saved, and that one is saved whole.
    const isStopped = stops('save');
    if (isStopped !== false && (await isStopped)) return;
    const soft = softIn(state());
    if (soft.toAsk.length > 0) return set({ soft: soft.toAsk });
    const located = locationOf(why);
    if (located === null) return set({ isAskedWhy: true });

    // Read before the wait: another member can sign in during it, and nothing stands here then.
    const said = finalAnswers(definition, state(), state().today, soft.passed);
    const final: FinalAnswers = {
      ...said,
      consent: { at: consentAt, notice_version },
      location: located.location,
      flags: [...said.flags, ...located.flags].sort(),
      atHome,
    };
    const isHere = () => desk.form === form;
    // From here the button is off, so a second tap finds nothing to press.
    set({ stage: 'saving', trouble: null });
    const isWritten = await desk.settle();
    if (isHere() && !isWritten) return set({ stage: 'form' });
    try {
      const { reference } = await records.save(draftId, final);
      const ownCount = await countOwn(records, desk.parts.keptWaiting());
      // The household is with its member. Whoever is here now is told nothing of it.
      if (!isHere()) return;
      notePlace(desk);
      desk.leave({ stage: 'saved', saved: { reference, ownCount } });
    } catch (error) {
      if (!isHere()) return;
      const isMissing = isConsentMissing(error);
      set({ stage: 'form', trouble: isMissing ? null : { at: 'save', isFull: isFull(error) } });
      // Trying again would be refused again. The question that is missing helps.
      if (isMissing) reviewing.stopAt('consent', [missing(count)], true);
    }
  }
  return reviewing;
}
