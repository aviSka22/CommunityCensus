import type { FormDefinition, Question } from '@/services/form-engine';
import {
  ALL_TYPES,
  HIDES_MANDATORY,
  understood,
  VERSION_1,
  VERSION_2,
} from '@/services/form-engine/testing';

import { formFiles } from './form-files';

const withLabel = (label: Question['label']) => (question: Question) =>
  question.code === 'mobile' ? { ...question, label } : question;

const FIXTURES: ReadonlyMap<string, FormDefinition> = new Map([
  ['form-all-types', ALL_TYPES],
  ['form-condition-hides-mandatory', HIDES_MANDATORY],
  ['form-mandatory-change-v2', VERSION_2],
  [
    // The matrix has to see a word that no phone holds on one line (PA-52).
    'form-long-word',
    {
      ...VERSION_1,
      questions: VERSION_1.questions.map(
        withLabel({ kn: `${'ದೂರವಾಣಿ'.repeat(12)} ಸಂಖ್ಯೆ`, en: `${'Telephone'.repeat(12)} number` }),
      ),
    },
  ],
]);

/** The forms that can be previewed: those of the repository, and the fixtures of the engine. */
export const formNames: readonly string[] = [...Object.keys(formFiles), ...FIXTURES.keys()];

/** Throws for a form that this build does not understand, so that a picture of it is missed. */
export const formNamed = (name: string): FormDefinition =>
  FIXTURES.get(name) ?? understood(formFiles[name]);

/** The form with no condition and no age rule: a picture then shows every question there is. */
export const everythingAsked = (definition: FormDefinition): FormDefinition => ({
  ...definition,
  questions: definition.questions.map((question) => ({
    ...question,
    condition: undefined,
    ask_age: undefined,
  })),
});
