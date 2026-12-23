import type { Answers, FinalAnswers } from '@/services/record-store/types';

import { readAnswer, type Around } from './answer-types';
import type { SoftProblem } from './checks';
import type { FormDefinition, Given, Question } from './types';
import { buildView } from './view';

const finalOf = (asked: readonly Question[], answers: Answers, around: Around): Answers =>
  Object.fromEntries(
    asked.map((question) => [
      question.code,
      readAnswer(question, answers[question.code], around).answer,
    ]),
  );

/**
 * What the record says: every question that was asked, tidied and in the type's own form, and null
 * where it was left open. A question that was not asked is not there at all, whatever the draft
 * still holds for it. For a form that `checkAll` finds nothing hard in; what cannot stand comes
 * out as it was typed, and the record store refuses it.
 *
 * `passedSoft` is what `checkAll` raised at Save, every one of which the member has passed.
 */
export function finalAnswers(
  definition: FormDefinition,
  given: Given,
  today: string,
  passedSoft: readonly SoftProblem[],
): Pick<FinalAnswers, 'answers' | 'persons' | 'flags'> {
  const { answers, persons } = given;
  const around = { today, persons };
  const view = buildView(definition, given, today);
  return {
    answers: finalOf(
      view.steps.flatMap(({ questions }) => questions),
      answers,
      around,
    ),
    persons: Object.fromEntries(
      persons.map((person, at) => [
        person.id,
        finalOf(view.members[at]?.questions ?? [], person.answers, around),
      ]),
    ),
    flags: [...new Set(passedSoft.map(({ code }) => code))].sort(),
  };
}
