import { headNameIn } from '@/services/duplicates/household-key';
import { CORE } from '@/services/form-engine';

import type { Answer, Answers, Draft, DraftContent, RecordContent } from './types';

/** A question that was left open says as much as one that nobody has touched. */
const isNothing = (answer: Answer | undefined): boolean =>
  answer === undefined ||
  answer === null ||
  answer === '' ||
  (typeof answer === 'object' && Object.keys(answer).length === 0);

type Told = string | number | boolean | null | undefined | object;

/** In whatever order the parts of the two were written. */
function isSame(one: Told, other: Told): boolean {
  if (typeof one !== 'object' || typeof other !== 'object' || one === null || other === null) {
    return one === other;
  }
  const names = new Set([...Object.keys(one), ...Object.keys(other)]);
  return [...names].every((name) =>
    isSame((one as Record<string, Told>)[name], (other as Record<string, Told>)[name]),
  );
}

const given = (answers: Answers): Answers =>
  Object.fromEntries(Object.entries(answers).filter(([, answer]) => !isNothing(answer)));

/** The name of the head stands with the household in one of the two, and on the head in the other. */
function told(content: DraftContent) {
  const { [CORE.headName]: _held, ...answers } = content.answers;
  return {
    head: headNameIn(content),
    answers: given(answers),
    persons: content.persons.map((person) => ({ id: person.id, answers: given(person.answers) })),
  };
}

/**
 * Whether the change of a household says what the household says already. Any doubt is a change:
 * the same name with another space in it is one too.
 */
export const isUnchanged = (
  change: Pick<Draft, 'answers' | 'persons' | 'atHome' | 'place'>,
  saved: Pick<RecordContent, 'answers' | 'persons' | 'at_home' | 'place'>,
): boolean =>
  change.atHome === saved.at_home &&
  isSame(change.place, saved.place) &&
  isSame(told(change), told(saved));
