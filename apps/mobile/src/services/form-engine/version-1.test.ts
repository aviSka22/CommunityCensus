/** @jest-environment node */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { optionsOf } from './answer-types';
import { VERSION_1 } from './testing';
import type { Question } from './types';

interface Code {
  readonly code: string;
  readonly scope: string;
  readonly type: string;
  readonly options?: readonly string[];
  readonly asked_with?: { readonly question: string; readonly option: string };
}
const file = join(__dirname, '../../../../../data/reference/forms/core-codes-v1.json');
const { questions: known } = JSON.parse(readFileSync(file, 'utf8')) as {
  readonly questions: readonly Code[];
};

/** One question as the file of the codes writes it. */
const codeOf = (question: Question): Code => {
  const { code, scope, type, condition } = question;
  const options = type === 'yes_no' ? [] : optionsOf(VERSION_1, question);
  return {
    ...{ code, scope, type },
    ...(options.length === 0 ? {} : { options: options.map((option) => option.code) }),
    ...(condition?.when === 'has'
      ? { asked_with: { question: condition.question, option: condition.option } }
      : {}),
  };
};

describe('version 1 of the form', () => {
  it('asks what the file of the codes holds, in its codes and no other', () => {
    expect(VERSION_1.questions.map(codeOf)).toEqual(
      known.map(({ code, scope, type, options, asked_with }) => ({
        ...{ code, scope, type },
        ...(options === undefined ? {} : { options }),
        ...(asked_with === undefined ? {} : { asked_with }),
      })),
    );
  });

  it('requires what master plan Part 7 calls mandatory', () => {
    const open = VERSION_1.questions.filter(({ mandatory }) => !mandatory);
    expect(open.map(({ code }) => code)).toEqual([
      ...['income_band', 'house_ownership', 'house_type', 'land'],
      'own_mobile',
    ]);
  });

  it.each(['kn', 'en'] as const)('has its own words for everything it asks, in %s', (language) => {
    const labels = VERSION_1.questions.map(({ label }) => label[language]);
    expect(new Set(labels).size).toBe(labels.length);
    for (const question of VERSION_1.questions) {
      const words = optionsOf(VERSION_1, question).map((option) => option[language]);
      expect(new Set(words).size).toBe(words.length);
      for (const each of [question.label[language], ...words]) expect(each).toMatch(/\p{L}/u);
    }
  });
});
