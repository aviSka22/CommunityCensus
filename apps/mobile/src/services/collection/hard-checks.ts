import type { Answer, Answers, Place, YesOrNo } from '@/services/record-store/types';
import { normaliseForSave } from '@/services/text/normalise';

import { CONSENT, COUNT, HOUSEHOLD, isAsked, type Page, type Question } from './fixed-form';

/** Why the member cannot go on. The question's code says where, or `at_home` and `place`. */
export type Problem = 'missing' | 'not_ten_digits';
export type Problems = Readonly<Record<string, Problem>>;

/** What was answered so far. */
export interface Filled {
  readonly atHome: YesOrNo | null;
  readonly answers: Answers;
  readonly place: Place | null;
}

const TEN_DIGITS = /^\d{10}$/;

/** A text of nothing but spaces answers nothing. */
export const isGiven = (answer: Answer | undefined): boolean =>
  typeof answer === 'string' ? normaliseForSave(answer) !== '' : (answer ?? null) !== null;

/** What is wrong with one answer, or null. */
export function problemOf(question: Question, answers: Answers): Problem | null {
  if (!isAsked(question, answers)) return null;
  const answer = answers[question.code];
  if (!isGiven(answer)) return question.required ? 'missing' : null;
  if (question.type === 'mobile' && !TEN_DIGITS.test(String(answer))) return 'not_ten_digits';
  return null;
}

const ofQuestions = (questions: readonly Question[], answers: Answers): [string, Problem][] =>
  questions.flatMap((question) => {
    const problem = problemOf(question, answers);
    return problem === null ? [] : [[question.code, problem]];
  });

const CHECKS: Readonly<Record<Page, (filled: Filled) => [string, Problem][]>> = {
  meeting: ({ atHome }) => (atHome === null ? [['at_home', 'missing']] : []),
  // A family that does not want to be counted is asked nothing more.
  consent: ({ answers }) => (answers[COUNT.code] === 'no' ? [] : ofQuestions(CONSENT, answers)),
  place: ({ place }) => (place === null ? [['place', 'missing']] : []),
  household: ({ answers }) => ofQuestions(HOUSEHOLD, answers),
  review: () => [],
};

/** Everything that keeps the member on this page, in the order of the questions. */
export const problemsOn = (page: Page, filled: Filled): Problems =>
  Object.fromEntries(CHECKS[page](filled));
