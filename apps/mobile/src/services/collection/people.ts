import {
  ADULT,
  ageOn,
  CORE,
  HEAD,
  headOf,
  presets,
  type Given,
  type Question,
} from '@/services/form-engine';
import type { DraftContent, DraftPerson, Person } from '@/services/record-store/types';

import { preset, type Act } from './acts';

/**
 * Whom "Who is answering" lists: the members of 18 or over (Part 9), and everyone where nobody
 * is, as in a household that a child is the head of (D3).
 */
export function whoCanAnswer<Someone extends Person>(
  persons: readonly Someone[],
  today: string,
): readonly Someone[] {
  const adults = persons.filter(({ answers }) => (ageOn(answers[CORE.birth], today) ?? 0) >= ADULT);
  return adults.length === 0 ? persons : adults;
}

/**
 * The options that are not offered. The first person alone can be the head, so that the name in
 * the household's step is theirs, and who is the head stays it. The form takes nothing else either.
 */
export const leftOut =
  (persons: readonly Person[]) =>
  ({ code, options = [] }: Question, person: string | null): readonly string[] => {
    if (code !== CORE.relation) return [];
    if (person === headOf(persons)?.id) {
      return options.map((option) => option.code).filter((option) => option !== HEAD);
    }
    return person === persons[0]?.id ? [] : [HEAD];
  };

/** Who answers, as long as that person still can: whoever has gone, or is a child, is no answer. */
function respondentOf({ answers, persons }: DraftContent, today: string): string | null {
  const answer = answers[CORE.respondent];
  return whoCanAnswer(persons, today).find(({ id }) => id === answer)?.id ?? null;
}

/**
 * What the pages and the engine are given. The draft holds the name of the head once, and the
 * form asks for it twice; and it keeps who answers, also while that person cannot.
 */
export function givenOf(
  content: DraftContent,
  today: string,
): Given & { readonly persons: readonly DraftPerson[] } {
  const head = headOf(content.persons);
  return {
    answers: {
      ...content.answers,
      ...(head === undefined ? {} : { [CORE.headName]: head.answers[CORE.name] ?? null }),
      [CORE.respondent]: respondentOf(content, today),
    },
    persons: content.persons,
  };
}

/** The head answers for the family when 18 or over, until the member says who does (PA-39). */
export const presetRespondent =
  (today: string): Act =>
  (content) => {
    const { respondent } = presets({}, content.persons, today);
    if (respondent === undefined || respondentOf(content, today) !== null) return content;
    return preset(content, CORE.respondent, respondent);
  };
