import type { Answer, Answers, Person } from '@/services/record-store/types';

import { ageOn } from './age';
import { CORE, HEAD } from './types';

/** `relation-gender-v1`: the relations that say the gender of a person. The others say none. */
export const RELATION_GENDER_V1: ReadonlyMap<Answer | undefined, 'male' | 'female'> = new Map([
  ['son', 'male'],
  ['father', 'male'],
  ['brother', 'male'],
  ['son_in_law', 'male'],
  ['grandson', 'male'],
  ['daughter', 'female'],
  ['mother', 'female'],
  ['sister', 'female'],
  ['daughter_in_law', 'female'],
  ['granddaughter', 'female'],
]);

export const ADULT = 18;

export const headOf = (persons: readonly Person[]): Person | undefined =>
  persons.find(({ answers }) => answers[CORE.relation] === HEAD);

/** By the code of the question. The respondent is of the household, the other two of the member. */
export type Presets = Partial<Record<'gender' | 'lives_where' | 'respondent', string>>;

/**
 * The only three answers that are ever chosen in advance (PA-39): the gender, where the relation
 * says it; living here; and the head as the one who answers, when 18 or over. The engine proposes
 * them; the form writes them down and shows each as chosen, to be changed with one tap.
 */
export function presets(member: Answers, members: readonly Person[], today: string): Presets {
  const gender = RELATION_GENDER_V1.get(member[CORE.relation]);
  const head = headOf(members);
  const age = ageOn(head?.answers[CORE.birth], today);
  return {
    ...(gender === undefined ? {} : { [CORE.gender]: gender }),
    [CORE.livesWhere]: 'here',
    ...(head === undefined || age === null || age < ADULT ? {} : { [CORE.respondent]: head.id }),
  };
}
