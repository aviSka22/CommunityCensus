import { CORE, presets } from '@/services/form-engine';
import type { Answer, Answers, DraftContent, DraftPerson } from '@/services/record-store/types';

/**
 * What one act of the member does to what was answered. The same act is done to what stands on the
 * screen and to what stands on the storage, and may be done again after a failure: so it says what
 * it sets, and doing it twice is doing it once.
 */
export type Act = (content: DraftContent) => DraftContent;

/** Nothing was given, or what was typed is gone again. */
export const isEmpty = (answer: Answer | undefined): boolean =>
  typeof answer === 'string'
    ? answer.trim() === ''
    : typeof answer !== 'number' && Object.keys(answer ?? {}).length === 0;

/** The answers of the household, or those of a person. */
type Answered = Pick<DraftPerson, 'answers' | 'presets'>;

const without = (marks: readonly string[] = [], code: string): readonly string[] =>
  marks.filter((one) => one !== code);

/** From here on the answer is the family's own, also when it is the one that stood there. */
export const give = <Of extends Answered>(to: Of, code: string, answer: Answer): Of => ({
  ...to,
  answers: { ...to.answers, [code]: answer },
  presets: without(to.presets, code),
});

/** The form chooses the answer in advance, and says so (PA-39). */
export const preset = <Of extends Answered>(to: Of, code: string, answer: Answer): Of => {
  const given = give(to, code, answer);
  return answer === null ? given : { ...given, presets: [...(given.presets ?? []), code] };
};

/** The gender follows the relation until somebody chooses it. */
function withGender(person: DraftPerson, today: string): DraftPerson {
  const isPreset = person.presets?.includes(CORE.gender) === true;
  const { gender = null } = presets(person.answers, [], today);
  const isFree = isPreset || isEmpty(person.answers[CORE.gender]);
  return isFree && (isPreset || gender !== null) ? preset(person, CORE.gender, gender) : person;
}

/** Of the household where `person` is null. An answer about somebody who has gone is dropped. */
export const answerTo =
  (person: string | null, code: string, answer: Answer, today: string): Act =>
  (content) => {
    if (person === null) return give(content, code, answer);
    const persons = content.persons.map((one) => {
      if (one.id !== person) return one;
      const given = give(one, code, answer);
      return code === CORE.relation ? withGender(given, today) : given;
    });
    return { ...content, persons };
  };

export function newPerson(id: string, today: string, answers: Answers = {}): DraftPerson {
  const chosen = presets(answers, [], today);
  return { id, answers: { ...answers, ...chosen }, presets: Object.keys(chosen) };
}

export const addPeople =
  (ids: readonly string[], today: string): Act =>
  (content) => {
    const isThere = new Set(content.persons.map(({ id }) => id));
    const added = ids.filter((id) => !isThere.has(id)).map((id) => newPerson(id, today));
    return { ...content, persons: [...content.persons, ...added] };
  };

export const removePeople =
  (ids: readonly string[]): Act =>
  (content) => ({
    ...content,
    persons: content.persons.filter(({ id }) => !ids.includes(id)),
  });

const isUntouched = ({ answers, presets: marks = [] }: DraftPerson): boolean =>
  Object.entries(answers).every(([code, answer]) => isEmpty(answer) || marks.includes(code));

/**
 * Whose cards go when there are so many too many: those at the end that nobody has touched, and
 * never the first one, who is the head. It can be fewer: what was entered goes only by Remove.
 */
export const untouched = (persons: readonly DraftPerson[], tooMany: number): readonly string[] =>
  persons
    .slice(1)
    .filter(isUntouched)
    .slice(-tooMany)
    .map(({ id }) => id);
