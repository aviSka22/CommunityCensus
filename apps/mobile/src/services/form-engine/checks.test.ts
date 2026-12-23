/** @jest-environment node */
import { translate } from '@/i18n/translate';
import type { Answer, Answers } from '@/services/record-store/types';

import {
  checkAll,
  checkField,
  checkStep,
  notPassed,
  type HardProblem,
  type SoftProblem,
} from './checks';
import {
  ALL_TYPES,
  answered,
  FAMILY,
  given,
  HIDES_MANDATORY,
  person,
  question,
  TODAY,
  VERSION_1,
  VERSION_2,
} from './testing';
import type { Given } from './types';

/** Without the wording, which has its own test. */
const places = (problems: readonly (HardProblem | SoftProblem)[]) =>
  problems.map(({ code, question: beside, person: of }) => [code, beside, of]);
const hardOf = (draft: Given) => places(checkAll(VERSION_1, draft, TODAY).hard);
const softOf = (draft: Given) => checkAll(VERSION_1, draft, TODAY).soft;

const people = (count: number, answers: (at: number) => Answers = () => ({})): Given => ({
  ...FAMILY,
  persons: Array.from({ length: count }, (_, at) => {
    const [head] = FAMILY.persons;
    const own = { name: `Sample ${at + 1}`, relation: at === 0 ? 'head' : 'other_relative' };
    return person(`p${at + 1}`, { ...head?.answers, ...own, ...answers(at) });
  }),
});

it('finds nothing in a family with nothing wrong', () => {
  expect(checkAll(VERSION_1, FAMILY, TODAY, () => false)).toEqual({ hard: [], soft: [] });
});

describe('the five hard checks, each beside its own question', () => {
  const birth = (answer: Answer) => answered(FAMILY, 'p1', 'birth', answer);
  it.each<[string, Given, unknown]>([
    [
      'mandatory_missing, of the household',
      answered(FAMILY, null, 'ration_card', null),
      ['mandatory_missing', 'ration_card', null],
    ],
    [
      'mandatory_missing, of a person',
      answered(FAMILY, 'p1', 'education', null),
      ['mandatory_missing', 'education', 'p1'],
    ],
    [
      'mandatory_missing, only spaces',
      answered(FAMILY, null, 'head_name', '   '),
      ['mandatory_missing', 'head_name', null],
    ],
    ['age_over_120, a stated age', birth({ age: 121 }), ['age_over_120', 'birth', 'p1']],
    [
      'age_over_120, by the date',
      birth({ birth_date: '1900-1-1' }),
      ['age_over_120', 'birth', 'p1'],
    ],
    [
      'mobile_not_ten_digits',
      answered(FAMILY, null, 'mobile', '012345'),
      ['mobile_not_ten_digits', 'mobile', null],
    ],
    [
      'mobile_not_ten_digits, one that may stay open',
      answered(FAMILY, 'p1', 'own_mobile', '012345'),
      ['mobile_not_ten_digits', 'own_mobile', 'p1'],
    ],
    ['no_head', answered(FAMILY, 'p1', 'relation', 'mother'), ['no_head', 'relation', 'p1']],
    ['no_head, nobody at all', { ...FAMILY, persons: [] }, ['no_head', 'relation', null]],
  ])('%s', (_, draft, problem) => {
    expect(hardOf(draft)[0]).toEqual(problem);
  });

  it('date_in_future: the questions that hang on the age are hidden, so it stands alone', () => {
    expect(hardOf(birth({ birth_date: '2027-3-9' }))).toEqual([['date_in_future', 'birth', 'p1']]);
    expect(hardOf(birth({ birth_date: '1990-3-' }))).toEqual([['not_a_date', 'birth', 'p1']]);
  });

  it('no_head: once for the family, and not where the head is not the first', () => {
    const related = (...relations: string[]) =>
      people(relations.length, (at) => ({ relation: relations[at] ?? '' }));
    expect(hardOf(related('mother', 'son', 'daughter'))).toEqual([['no_head', 'relation', 'p1']]);
    expect(hardOf(related('mother', 'head', 'daughter'))).toEqual([]);
  });

  it('raises the missing answer of a relation before the missing head', () => {
    expect(hardOf(answered(FAMILY, 'p1', 'relation', null))).toEqual([
      ['mandatory_missing', 'relation', 'p1'],
    ]);
  });

  it('asks again who answers when that person is not in the family any more', () => {
    expect(hardOf(answered(FAMILY, null, 'respondent', 'gone'))).toEqual([
      ['mandatory_missing', 'respondent', null],
    ]);
  });

  it('gives them in the order of the screen', () => {
    const draft = given({ ration_card: 'none' }, person('p1', { name: 'Sample' }), person('p2'));
    expect(hardOf(draft)).toEqual([
      ...['consent_count', 'consent_contact', 'sub_community', 'head_name', 'mobile'].map(
        (code) => ['mandatory_missing', code, null],
      ),
      ...['relation', 'gender', 'birth', 'lives_where'].map((code) => [
        ...['mandatory_missing', code, 'p1'],
      ]),
      ...['name', 'relation', 'gender', 'birth', 'lives_where'].map((code) => [
        ...['mandatory_missing', code, 'p2'],
      ]),
      ['mandatory_missing', 'respondent', null],
    ]);
  });
});

describe('leaving a field', () => {
  const check = (code: string, answer: Answer, id: string | null = null) =>
    checkField(question(ALL_TYPES, code), answered(FAMILY, id, code, answer), TODAY, id)?.code;

  it.each<[string, Answer, string | null, string | undefined]>([
    ['mobile', '012345', null, 'mobile_not_ten_digits'],
    ['mobile', '೦೧೨೩೪೫೬೭೮೯', null, undefined],
    ['q003', 'ten', null, 'not_a_number'],
    ['q005', '1990-2-30', null, 'not_a_date'],
    ['birth', { birth_date: '2027-3-9' }, 'p1', 'date_in_future'],
    ['birth', { age: 130 }, 'p1', 'age_over_120'],
    ['birth', { age: 30 }, 'p1', undefined],
  ])('%s: %j', (code, answer, id, problem) => expect(check(code, answer, id)).toBe(problem));

  it('does not ask for an answer that has not been given yet', () => {
    expect(check('mobile', '')).toBeUndefined();
    expect(check('mobile', null)).toBeUndefined();
    expect(check('birth', null, 'p1')).toBeUndefined();
  });
});

describe('the four soft checks', () => {
  it('family_over_15: from the sixteenth person', () => {
    expect(softOf(people(15))).toEqual([]);
    expect(places(softOf(people(16)))).toEqual([['family_over_15', 'name', 'p16']]);
  });

  it('head_under_18: by the age of the head alone', () => {
    const aged = (age: number) => people(2, (at) => ({ birth: { age: at === 0 ? age : 5 } }));
    expect(softOf(aged(18))).toEqual([]);
    expect(places(softOf(aged(17)))).toEqual([['head_under_18', 'birth', 'p1']]);
    // While the age is not known there is nothing to ask about.
    expect(softOf(answered(aged(17), 'p1', 'birth', null))).toEqual([]);
  });

  it('same_name_twice: by the comparison key, one for each name', () => {
    const named = (...names: string[]) => people(names.length, (at) => ({ name: names[at] ?? '' }));
    expect(softOf(named('ಕೆ. ರಾಜು', 'ರಾಜು', 'Raju'))).toEqual([]);
    const twice = softOf(named('K.R.  Raju', 'Uma', ' kr raju', 'uma', 'UMA'));
    expect(places(twice)).toEqual([
      ['same_name_twice', 'name', 'p3'],
      ['same_name_twice', 'name', 'p4'],
    ]);
    expect(twice.map(({ words }) => translate('en', words))).toEqual([
      'More than one person has the name K.R. Raju.',
      'More than one person has the name Uma.',
    ]);
  });

  it('does not take two names that are still open for one name', () => {
    expect(softOf(people(3, () => ({ name: null })))).toEqual([]);
    expect(softOf(people(3, () => ({ name: ' . ' })))).toEqual([]);
  });

  it('mobile_on_phone: by the lookup it is given, with the number as it is saved', () => {
    const seen: string[] = [];
    const lookup = (mobile: string) => seen.push(mobile) > 0;
    const typed = answered(FAMILY, null, 'mobile', '೦೧೨೩೪೫೬೭೮೯');
    const { soft } = checkStep(VERSION_1, typed, TODAY, 'household', lookup);
    expect(places(soft)).toEqual([['mobile_on_phone', 'mobile', null]]);
    expect(seen).toEqual(['0123456789']);
    // Not asked for a number that is not one, nor where nothing can be looked up (before S15).
    const short = answered(FAMILY, null, 'mobile', '0123');
    expect(checkStep(VERSION_1, short, TODAY, 'household', lookup).soft).toEqual([]);
    expect(seen).toHaveLength(1);
    expect(checkStep(VERSION_1, FAMILY, TODAY, 'household').soft).toEqual([]);
  });

  it('does not ask again about what was passed, until the answers behind it change', () => {
    const large = people(16);
    const passed = softOf(large);
    expect(notPassed(softOf(large), passed)).toEqual([]);
    // Another answer changes nothing; one person more does.
    expect(notPassed(softOf(answered(large, 'p2', 'work', 'student')), passed)).toEqual([]);
    expect(places(notPassed(softOf(people(17)), passed))).toEqual([
      ['family_over_15', 'name', 'p16'],
    ]);
    const same = softOf(people(2, () => ({ name: 'Uma' })));
    expect(notPassed(softOf(people(2, () => ({ name: 'Uma' }))), same)).toEqual([]);
    expect(notPassed(softOf(people(2, () => ({ name: 'Raju' }))), same)).toHaveLength(1);
  });

  it.each<[string, Given, Given]>([
    [
      'a third person of the same name',
      people(2, () => ({ name: 'Uma' })),
      people(3, () => ({ name: 'Uma' })),
    ],
    [
      'another age of a young head',
      people(1, () => ({ birth: { age: 17 } })),
      people(1, () => ({ birth: { age: 7 } })),
    ],
    [
      'another mobile number that is on this phone too',
      answered(FAMILY, null, 'mobile', '0123456789'),
      answered(FAMILY, null, 'mobile', '0123456780'),
    ],
  ])('asks again after %s', (_, before, after) => {
    const soft = (draft: Given) => checkAll(VERSION_1, draft, TODAY, () => true).soft;
    const passed = soft(before);
    expect(notPassed(soft(before), passed)).toEqual([]);
    expect(notPassed(soft(after), passed)).toHaveLength(1);
  });
});

describe('one step', () => {
  it('holds only what its own screens ask', () => {
    const empty = given({}, person('p1'));
    const step = (one: Parameters<typeof checkStep>[3]) =>
      places(checkStep(VERSION_1, empty, TODAY, one).hard).map(([, code]) => code);
    expect(step('consent')).toEqual(['consent_count', 'consent_contact']);
    expect(step('place')).toEqual([]);
    expect(step('household')).toEqual(['sub_community', 'head_name', 'mobile', 'ration_card']);
    expect(step('members')).toEqual([
      ...['name', 'relation', 'gender', 'birth', 'lives_where', 'respondent'],
    ]);
    expect(step('review')).toEqual([]);
  });

  it('asks for the head only in the members step and at Save', () => {
    const without = answered(FAMILY, 'p1', 'relation', 'mother');
    expect(checkStep(VERSION_1, without, TODAY, 'household').hard).toEqual([]);
    expect(places(checkStep(VERSION_1, without, TODAY, 'members').hard)).toEqual([
      ['no_head', 'relation', 'p1'],
    ]);
  });
});

describe('hidden and mandatory', () => {
  it('never keeps anyone from going on', () => {
    const [head] = [person('p1', { relation: 'head' })];
    const without = given({ consent_count: 'yes', consent_contact: 'yes', q001: 'no' }, head);
    expect(checkAll(HIDES_MANDATORY, without, TODAY)).toEqual({ hard: [], soft: [] });
    // The answers from before the change are hidden with their questions, wrong ones too.
    const kept = answered(answered(without, null, 'q002', 'yes'), null, 'q003', 'ten');
    expect(checkAll(HIDES_MANDATORY, kept, TODAY).hard).toEqual([]);
    expect(
      places(checkAll(HIDES_MANDATORY, answered(kept, null, 'q001', 'yes'), TODAY).hard),
    ).toEqual([
      ['not_a_number', 'q003', null],
      ['mandatory_missing', 'q004', 'p1'],
    ]);
  });
});

describe('a question that becomes mandatory', () => {
  it('is asked only of a household that was begun on the version that says so', () => {
    // The draft keeps the version it was begun on (`form_version` of the draft, S06).
    expect(checkAll(VERSION_1, FAMILY, TODAY).hard).toEqual([]);
    expect(places(checkAll(VERSION_2, FAMILY, TODAY).hard)).toEqual([
      ['mandatory_missing', 'land', null],
      ['mandatory_missing', 'q001', null],
    ]);
  });
});

describe('the wording', () => {
  const wrong: Given = {
    answers: { ...FAMILY.answers, mobile: '0123', q005: '1990-2-30', q003: 'ten' },
    persons: [
      person('p1', { name: 'Uma', relation: 'mother', birth: { age: 130 } }),
      person('p2', { name: 'uma', relation: 'son', birth: { birth_date: '2030-1-1' } }),
    ],
  };
  const all = checkAll(ALL_TYPES, wrong, TODAY);
  const large = checkAll(
    VERSION_1,
    people(16, () => ({ birth: { age: 9 } })),
    TODAY,
    () => true,
  );
  const problems = [...all.hard, ...all.soft, ...large.soft];

  it('says each of the eleven in both languages, and differently', () => {
    const codes = [...new Set(problems.map(({ code }) => code))].sort();
    expect(codes).toEqual([
      ...['age_over_120', 'date_in_future', 'family_over_15', 'head_under_18'],
      ...['mandatory_missing', 'mobile_not_ten_digits', 'mobile_on_phone', 'no_head'],
      ...['not_a_date', 'not_a_number', 'same_name_twice'],
    ]);
    const said = (language: 'kn' | 'en') =>
      new Set(
        codes.map((code) =>
          translate(language, problems.find((one) => one.code === code)?.words ?? { text: '' }),
        ),
      );
    expect(said('kn').size).toBe(11);
    expect(said('en').size).toBe(11);
    for (const words of said('kn')) expect(words).toMatch(/[\u0C80-\u0CFF]/);
  });
});
