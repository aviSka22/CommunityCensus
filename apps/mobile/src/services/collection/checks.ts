import type { TextKey } from '@/i18n/translate';
import {
  buildView,
  checkAll,
  checkStep,
  notPassed,
  type HardProblem,
  type SoftProblem,
} from '@/services/form-engine';
import { placeOf } from '@/services/places/place';

import { pageOf, PAGES, stepOfPage, type Page } from './pages';
import type { CollectionState, Lookups, QuestionAt } from './types';

/** The two answers of the visit that are to no question of the form, as `look` names them. */
export const AT_HOME = 'at_home';
export const PLACE = 'place';

/** No to being counted. Then nothing more is asked, and nothing stays. */
export const isRefused = ({ definition, answers }: CollectionState): boolean =>
  definition !== null && answers[definition.consent.count_question] === 'no';

export const missing = (
  question: string,
  words: TextKey = 'check.hard.mandatory_missing',
): HardProblem => ({
  kind: 'hard',
  code: 'mandatory_missing',
  question,
  person: null,
  words,
});

/** What keeps the member on a page, in the order of its questions. */
export function problemsOn(
  page: Page,
  state: CollectionState,
  { isOnThisPhone }: Lookups,
): readonly HardProblem[] {
  const { definition, today, atHome, place } = state;
  if (page === 'meeting') {
    return atHome === null ? [missing(AT_HOME)] : [];
  }
  if (page === 'place') return placeOf(place) === null ? [missing(PLACE, 'place.missing')] : [];
  if (definition === null || (page === 'consent' && isRefused(state))) return [];
  const { hard } = checkStep(definition, state, today, stepOfPage(page), isOnThisPhone);
  const isHere = ({ question }: HardProblem) =>
    definition.questions.some((one) => one.code === question && pageOf(one) === page);
  return hard.filter(isHere);
}

/** The questions that a page asks now, of the household or of each person. */
export function askedOn(page: Page, state: CollectionState): readonly QuestionAt[] {
  if (state.definition === null) return [];
  const { steps, members } = buildView(state.definition, state, state.today);
  if (page === 'members') {
    return members.flatMap(({ id, questions }) =>
      questions.map(({ code }) => ({ at: code, person: id })),
    );
  }
  return steps
    .flatMap(({ questions }) => questions)
    .filter((question) => pageOf(question) === page)
    .map(({ code }) => ({ at: code, person: null }));
}

/** The pages on both sides of one: without that of the added questions, where it asks nothing. */
export function neighbours(
  page: Page,
  state: CollectionState,
): { readonly before: Page | null; readonly after: Page } {
  const stands = (one: Page) => one !== 'added' || askedOn(one, state).length > 0;
  const at = PAGES.indexOf(page);
  return {
    before: PAGES.slice(0, at).filter(stands).at(-1) ?? null,
    after: PAGES.slice(at + 1).find(stands) ?? 'review',
  };
}

/** What may be right and is worth a second look: the part that was passed, and what is to be asked. */
export function softIn(
  state: CollectionState,
  { isOnThisPhone }: Lookups,
): { readonly passed: readonly SoftProblem[]; readonly toAsk: readonly SoftProblem[] } {
  const { definition, today } = state;
  if (definition === null) return { passed: [], toAsk: [] };
  const { soft } = checkAll(definition, state, today, isOnThisPhone);
  const toAsk = notPassed(soft, state.passed);
  return { passed: soft.filter((problem) => !toAsk.includes(problem)), toAsk };
}
