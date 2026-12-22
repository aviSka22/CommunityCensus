/** @jest-environment node */
import type { Answers } from '@/services/record-store/types';

import { holds } from './conditions';
import {
  ALL_TYPES,
  answered,
  FAMILY,
  given,
  HIDES_MANDATORY,
  person,
  TODAY,
  VERSION_1,
  VERSION_2,
} from './testing';
import { STEPS, type FormDefinition, type Given } from './types';
import { buildView, inScreenOrder } from './view';

const asked = (definition: FormDefinition, draft: Given) => {
  const { steps, members } = buildView(definition, draft, TODAY);
  return [...steps, ...members].flatMap(({ questions }) => questions.map(({ code }) => code));
};
const ofPerson = (definition: FormDefinition, answers: Answers, household: Answers = {}) =>
  buildView(definition, given(household, person('p1', answers)), TODAY).members[0]?.questions.map(
    ({ code }) => code,
  );

it('gives the five steps in order, with the questions of each, and the people', () => {
  const { steps, members } = buildView(VERSION_1, FAMILY, TODAY);
  expect(steps.map(({ step }) => step)).toEqual(STEPS);
  expect(steps.map(({ questions }) => questions.map(({ code }) => code))).toEqual([
    ['consent_count', 'consent_contact'],
    [],
    [
      ...['sub_community', 'head_name', 'mobile', 'ration_card'],
      ...['income_band', 'house_ownership', 'house_type', 'land'],
    ],
    ['respondent'],
    [],
  ]);
  expect(members).toEqual([{ id: 'p1', questions: expect.any(Array) as unknown }]);
});

it('gives the same view for the same answers, and changes nothing it is given', () => {
  const draft = Object.freeze({ ...FAMILY, answers: Object.freeze({ ...FAMILY.answers }) });
  expect(buildView(VERSION_1, draft, TODAY)).toEqual(buildView(VERSION_1, draft, TODAY));
});

describe('the order (PA-39)', () => {
  it.each([
    ['version 1', VERSION_1],
    ['version 2 of the tests', VERSION_2],
    ['the form of all types', ALL_TYPES],
  ])('%s asks no question that may stay open before one that needs an answer', (_, definition) => {
    // Every question at once, whatever is asked of whom.
    const everything = inScreenOrder({
      ...definition,
      questions: definition.questions.map(({ condition: _c, ask_age: _a, ...rest }) => rest),
    });
    const groups = STEPS.flatMap((step) => [
      everything.filter((one) => one.scope === 'household' && (one.step ?? 'household') === step),
      ...(step === 'members' ? [everything.filter(({ scope }) => scope === 'member')] : []),
    ]);
    expect(groups.flat()).toHaveLength(definition.questions.length);
    for (const group of groups) {
      const mandatory = group.map((one) => one.mandatory);
      expect(mandatory).toEqual([...mandatory].sort((a, b) => Number(b) - Number(a)));
      // Within each of the two, as the form has them.
      for (const which of [true, false]) {
        const places = group
          .filter((one) => one.mandatory === which)
          .map(({ code }) => definition.questions.findIndex((one) => one.code === code));
        expect(places).toEqual([...places].sort((a, b) => a - b));
      }
    }
  });

  it('puts the added question that needs an answer before the others that do not', () => {
    const household = buildView(ALL_TYPES, given({}), TODAY).steps[2]?.questions;
    expect(household?.map(({ code }) => code)).toEqual([
      ...['sub_community', 'head_name', 'mobile', 'q002', 'q003', 'q001', 'q005', 'q006'],
    ]);
  });
});

describe('conditions', () => {
  it.each([
    ['has', 'yes', 'yes', true],
    ['has', 'yes', 'no', false],
    ['has', 'yes', undefined, false],
    ['has', 'yes', null, false],
    ['has', 'a', ['a', 'b'], true],
    ['has', 'c', ['a', 'b'], false],
    ['has_not', 'yes', 'yes', false],
    ['has_not', 'yes', 'no', true],
    ['has_not', 'yes', undefined, true],
    ['has_not', 'a', ['a', 'b'], false],
    ['has_not', 'c', ['a', 'b'], true],
  ] as const)('%s %s, with the answer %j: %s', (when, option, answer, isMet) =>
    expect(holds({ question: 'q001', when, option }, answer)).toBe(isMet),
  );

  it.each<[string, Answers, string, boolean]>([
    ['has: not answered', {}, 'sub_community_other', false],
    ['has: another option', { sub_community: 'sc02' }, 'sub_community_other', false],
    ['has: the option', { sub_community: 'other' }, 'sub_community_other', true],
    ['has_not: not answered', {}, 'q003', true],
    ['has_not: another option', { q002: ['bicycle'] }, 'q003', true],
    ['has_not: the option', { q002: ['none'] }, 'q003', false],
    ['a retired option: not chosen', { q002: ['bicycle'] }, 'q004', false],
    ['a retired option: held from before', { q002: ['bicycle', 'bullock_cart'] }, 'q004', true],
  ])('%s', (_, answers, code, isAsked) =>
    expect(asked(ALL_TYPES, given(answers)).includes(code)).toBe(isAsked),
  );

  it('asks a person by an answer of the household, and by one of the same person', () => {
    expect(ofPerson(ALL_TYPES, {}, { q006: 'no' })).not.toContain('q007');
    expect(ofPerson(ALL_TYPES, {}, { q006: 'yes' })).toContain('q007');
    expect(ofPerson(ALL_TYPES, {}, { q006: 'yes' })).not.toContain('q008');
    expect(ofPerson(ALL_TYPES, { q007: 'yes' }, { q006: 'yes' })).toContain('q008');
    // One person's answer asks nothing of another, also where that one was not asked the first.
    const two = given({ q006: 'yes' }, person('p1', { q007: 'yes' }), person('p2'));
    const [first, second] = buildView(ALL_TYPES, two, TODAY).members;
    expect(first?.questions.map(({ code }) => code)).toContain('q008');
    expect(second?.questions.map(({ code }) => code)).not.toContain('q008');
    const classOfAnyAge: FormDefinition = {
      ...VERSION_1,
      questions: VERSION_1.questions.map(({ ask_age: ages, ...rest }) =>
        rest.code === 'study_class' || ages === undefined ? rest : { ...rest, ask_age: ages },
      ),
    };
    const pupil = person('p1', { birth: { age: 10 }, studying: 'yes' });
    const family = given({}, pupil, person('p2', { birth: { age: 60 } }));
    const codes = buildView(classOfAnyAge, family, TODAY).members.map(({ questions }) =>
      questions.some(({ code }) => code === 'study_class'),
    );
    expect(codes).toEqual([true, false]);
  });

  it('takes a question that is hidden as not answered, although the draft keeps its answer', () => {
    // Milk was sold while there was a cow. The cow is gone: neither question comes back.
    const before = given({ q001: 'yes', q002: 'yes', q003: 3 }, person('p1', { q004: 'yes' }));
    expect(asked(HIDES_MANDATORY, before)).toEqual([
      ...['consent_count', 'consent_contact', 'q001', 'q002', 'q003', 'relation', 'q004'],
    ]);
    const after = answered(before, null, 'q001', 'no');
    expect(asked(HIDES_MANDATORY, after)).toEqual([
      ...['consent_count', 'consent_contact', 'q001', 'relation'],
    ]);
    expect(asked(HIDES_MANDATORY, answered(after, null, 'q001', 'yes'))).toContain('q004');
  });
});

describe('the ages of Part 7', () => {
  const AGES = [2, 3, 5, 6, 14, 15, 17, 18, 25, 26];
  const rules: [string, (age: number) => boolean][] = [
    ['marital_status', (age) => age >= 18],
    ['education', (age) => age >= 6],
    ['studying', (age) => age >= 3 && age <= 25],
    ['work', (age) => age >= 15],
  ];
  const cases = AGES.flatMap((age) => rules.map(([code, isIn]) => [code, age, isIn(age)] as const));

  it('are 40 cases', () => expect(cases).toHaveLength(40));

  it.each(cases)('%s at %i: %s', (code, age, isAsked) => {
    expect(ofPerson(VERSION_1, { birth: { age } })?.includes(code)).toBe(isAsked);
    const birthday = { birth_date: `${2027 - age}-03-08` };
    expect(ofPerson(VERSION_1, { birth: birthday })?.includes(code)).toBe(isAsked);
  });

  it('ask the class only of one who is studying', () => {
    const birth = { age: 10 };
    expect(ofPerson(VERSION_1, { birth })).not.toContain('study_class');
    expect(ofPerson(VERSION_1, { birth, studying: 'no' })).not.toContain('study_class');
    expect(ofPerson(VERSION_1, { birth, studying: 'yes' })).toContain('study_class');
    // At 26 nobody is asked about studying, so the class is not asked either.
    expect(ofPerson(VERSION_1, { birth: { age: 26 }, studying: 'yes' })).not.toContain(
      'study_class',
    );
  });

  it.each([
    ['no answer', undefined],
    ['a part-filled date', { birth_date: '1990-3-' }],
    ['a date to come', { birth_date: '2030-01-01' }],
  ])('hide every question with an age while the age is not known: %s', (_, birth) => {
    const answers: Answers = birth === undefined ? { studying: 'yes' } : { birth };
    expect(ofPerson(VERSION_1, answers)).toEqual([
      ...['name', 'relation', 'gender', 'birth', 'lives_where', 'own_mobile'],
    ]);
  });
});
