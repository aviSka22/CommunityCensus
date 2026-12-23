import type { Answer, Answers, Person } from '@/services/record-store/types';

import versionOne from '../../../../../data/reference/forms/form-v0001.json';

import allTypes from './fixtures/form-all-types.json';
import hidesMandatory from './fixtures/form-condition-hides-mandatory.json';
import mandatoryChange from './fixtures/form-mandatory-change-v2.json';
import family from './fixtures/household-12-members.json';
import { CORE, type FormDefinition, type Given, type Question } from './types';
import { understands } from './understand';

/** For the tests of the engine and of what draws a form with it. */
export function understood(file: unknown): FormDefinition {
  if (!understands(file)) throw new Error('This form is not understood.');
  return file;
}
export const VERSION_1 = understood(versionOne);
export const VERSION_2 = understood(mandatoryChange);
export const ALL_TYPES = understood(allTypes);
export const HIDES_MANDATORY = understood(hidesMandatory);

export const TODAY = '2027-03-08';
/** Twelve people who answered every question of version 1, those not asked of them too. */
export const TWELVE: Given = family as Given;

export function question(definition: FormDefinition, code: string): Question {
  const found = definition.questions.find((one) => one.code === code);
  if (found === undefined) throw new Error(`The form has no question ${code}.`);
  return found;
}

export const person = (id: string, answers: Answers = {}): Person => ({ id, answers });
export const given = (answers: Answers, ...persons: Person[]): Given => ({ answers, persons });

/** The draft with one answer more: of a person, or of the household where `id` is null. */
export const answered = (before: Given, id: string | null, code: string, answer: Answer): Given =>
  id === null
    ? { ...before, answers: { ...before.answers, [code]: answer } }
    : {
        ...before,
        persons: before.persons.map((one) =>
          one.id === id ? { id, answers: { ...one.answers, [code]: answer } } : one,
        ),
      };

/** A family with nothing wrong: its head, of 40 years, answers. */
export const FAMILY: Given = given(
  {
    consent_count: 'yes',
    consent_contact: 'no',
    sub_community: 'sc01',
    head_name: 'ಮಾದರಿ ಹೆಸರು',
    mobile: '0123456789',
    ration_card: 'none',
    respondent: 'p1',
  },
  person('p1', {
    [CORE.name]: 'ಮಾದರಿ ಹೆಸರು',
    [CORE.relation]: 'head',
    [CORE.gender]: 'female',
    [CORE.birth]: { age: 40 },
    [CORE.livesWhere]: 'here',
    marital_status: 'married',
    education: 'sslc',
    work: 'home',
  }),
);
