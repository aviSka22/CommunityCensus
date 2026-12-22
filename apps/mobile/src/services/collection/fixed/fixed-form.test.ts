/** @jest-environment node */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { translate, type Words } from '@/i18n/translate';

import {
  CONSENT,
  HOUSEHOLD,
  isAsked,
  MEETING,
  optionWords,
  PAGES,
  stepOf,
  STEPS,
} from './fixed-form';

interface CodeFile {
  readonly questions: readonly {
    readonly code: string;
    readonly scope: string;
    readonly type: string;
    readonly options?: readonly string[];
    readonly asked_with?: object;
  }[];
}
const file = JSON.parse(
  readFileSync(
    join(__dirname, '../../../../../../data/reference/forms/core-codes-v1.json'),
    'utf8',
  ),
) as CodeFile;
const questions = [...CONSENT, ...HOUSEHOLD];

describe('the fixed form', () => {
  it('asks what the file of the codes holds for a household, in its words and no other', () => {
    const known = file.questions.filter(({ scope }) => scope === 'household');
    // Who is answering is picked from the family's members, whom S12 brings.
    expect(questions.map(({ code }) => code)).toEqual(
      known.map(({ code }) => code).filter((code) => code !== 'respondent'),
    );
    for (const { code, type, options, askedWith } of questions) {
      const one = known.find((question) => question.code === code);
      expect(type).toBe(one?.type);
      expect(askedWith).toEqual(one?.asked_with ?? null);
      if (type !== 'yes_no') expect(options).toEqual(one?.options ?? []);
    }
  });

  it('requires what master plan Part 7 calls mandatory, and asks the rest last', () => {
    expect(questions.filter(({ required }) => required).map(({ code }) => code)).toEqual([
      'consent_count',
      'consent_contact',
      'sub_community',
      'sub_community_other',
      'head_name',
      'mobile',
      'ration_card',
    ]);
    const required = HOUSEHOLD.map((question) => question.required);
    expect(required).toEqual([...required].sort((a, b) => Number(b) - Number(a)));
  });

  it('asks for the name of another sub-community only after Other', () => {
    const asked = (answers: Record<string, string>) =>
      HOUSEHOLD.filter((question) => isAsked(question, answers)).length;
    expect(asked({})).toBe(8);
    expect(asked({ sub_community: 'sc04' })).toBe(8);
    expect(asked({ sub_community: 'other' })).toBe(9);
  });

  it('counts four steps, the meeting place and the notice being one', () => {
    expect(PAGES.map((page) => stepOf[page])).toEqual([1, 1, 2, 3, 4]);
    expect(STEPS).toBe(4);
  });

  it('has its own words for every question and every answer, in both languages', () => {
    const all: [string, Words][] = [
      ...MEETING.map(({ id, words }): [string, Words] => [`at_home ${id}`, words]),
      ...questions.flatMap((question): [string, Words][] => [
        [question.code, question.label],
        ...question.options.map((option): [string, Words] => [
          `${question.code} ${option}`,
          optionWords(question, option),
        ]),
      ]),
    ];
    for (const language of ['en', 'kn'] as const) {
      for (const question of questions) {
        const answers = question.options.map((one) =>
          translate(language, optionWords(question, one)),
        );
        expect(new Set(answers).size).toBe(answers.length);
      }
      for (const [, words] of all) expect(translate(language, words)).toMatch(/\p{L}|\d/u);
    }
    expect([...translate.missing]).toEqual([]);
  });
});
