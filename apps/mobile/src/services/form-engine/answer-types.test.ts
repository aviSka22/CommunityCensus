/** @jest-environment node */
import type { Answer } from '@/services/record-store/types';

import { optionsOf, readAnswer, saidBy, type FormatCode, type Said } from './answer-types';
import { ALL_TYPES, person, question, TODAY } from './testing';

const read = (code: string, given: Answer | undefined) =>
  readAnswer(question(ALL_TYPES, code), given, { today: TODAY, persons: [person('p1')] });
const typedBirth = (birth: object) => birth as Answer;

describe('an answer is held as a record holds it', () => {
  it.each<[string, Answer | undefined, Answer]>([
    ['q001', 'well', 'well'],
    ['q006', 'no', 'no'],
    ['sub_community', 'sc02', 'sc02'],
    ['sub_community', '', null],
    ['q002', ['motorcycle', 'bicycle', 'motorcycle'], ['bicycle', 'motorcycle']],
    ['q002', [], null],
    ['q003', 4, 4],
    ['q003', 0, 0],
    ['q003', ' ೧೨ ', 12],
    ['q003', '', null],
    ['q004', '  ಎರಡು   ಪದ ', 'ಎರಡು ಪದ'],
    ['q004', '   ', null],
    ['q004', 'ಮನೆ ೧೨', 'ಮನೆ ೧೨'],
    ['head_name', ' K.  Raju ', 'K. Raju'],
    ['mobile', '೦೧೨೩೪೫೬೭೮೯', '0123456789'],
    ['mobile', '', null],
    ['q005', '1990-3-5', '1990-03-05'],
    ['q005', TODAY, TODAY],
    ['q005', '', null],
    ['birth', { age: 40 }, { age: 40 }],
    ['birth', { age: 0 }, { age: 0 }],
    ['birth', { birth_date: '1990-3-5' }, { birth_date: '1990-03-05' }],
    ['birth', typedBirth({ age: 12, birth_date: '1990-3-5' }), { birth_date: '1990-03-05' }],
    ['birth', typedBirth({}), null],
    ['respondent', 'p1', 'p1'],
    ['respondent', 'p2', null],
    ['q001', undefined, null],
    ['birth', null, null],
  ])('%s: %j is %j', (code, given, answer) =>
    expect(read(code, given)).toEqual({ answer, wrong: null }),
  );
});

describe('what cannot stand is named, and kept as it was typed', () => {
  it.each<[string, Answer, FormatCode | null]>([
    ['q003', 'ten', 'not_a_number'],
    ['q003', '1.5', 'not_a_number'],
    ['q003', '-1', 'not_a_number'],
    ['q003', '99999999999999999999', 'not_a_number'],
    ['q003', '10', null],
    ['mobile', '012345678', 'mobile_not_ten_digits'],
    ['mobile', '01234567890', 'mobile_not_ten_digits'],
    ['mobile', '01234 56789', 'mobile_not_ten_digits'],
    ['mobile', '0123456789', null],
    ['own_mobile', '01', 'mobile_not_ten_digits'],
    ['q005', '1990-3-', 'not_a_date'],
    ['q005', '1990-2-30', 'not_a_date'],
    ['q005', '2027-03-09', 'date_in_future'],
    ['birth', { birth_date: '1990-2-30' }, 'not_a_date'],
    ['birth', { birth_date: '2027-03-09' }, 'date_in_future'],
    ['birth', typedBirth({ age: 12, birth_date: '1990-3-' }), 'not_a_date'],
    ['birth', { age: 121 }, 'age_over_120'],
    ['birth', { age: 120 }, null],
    ['birth', { birth_date: '1906-03-08' }, 'age_over_120'],
    ['birth', { birth_date: '1906-03-09' }, null],
    // The date is what the record holds, so the date is what is checked.
    ['birth', typedBirth({ age: 121, birth_date: '1990-3-5' }), null],
    ['birth', typedBirth({ age: 12, birth_date: '1906-3-8' }), 'age_over_120'],
  ])('%s: %j is %s', (code, given, wrong) => {
    const found = read(code, given);
    expect(found.wrong).toBe(wrong);
    if (wrong === 'not_a_number' || wrong === 'not_a_date') expect(found.answer).toEqual(given);
  });
});

it('offers what the form lists, the retired options too, and Yes and No in both languages', () => {
  const codes = (code: string) =>
    optionsOf(ALL_TYPES, question(ALL_TYPES, code)).map((option) => option.code);
  expect(codes('q001')).toHaveLength(9);
  expect(codes('q002')).toEqual(['bicycle', 'motorcycle', 'bullock_cart', 'none']);
  expect(codes('sub_community')).toHaveLength(9);
  expect(codes('q006')).toEqual(['yes', 'no']);
  expect(codes('head_name')).toEqual([]);
  expect(optionsOf(ALL_TYPES, question(ALL_TYPES, 'q006'))[0]).toEqual({
    code: 'yes',
    kn: 'ಹೌದು',
    en: 'Yes',
  });
});

describe('what an answer says', () => {
  const saying = (code: string, given: Answer | undefined) =>
    saidBy(ALL_TYPES, question(ALL_TYPES, code), given, { today: TODAY, persons: [person('p1')] });

  it.each<[string, Answer | undefined, Said[]]>([
    ['mobile', ' 0123456789 ', [{ text: '0123456789' }]],
    ['q003', '೧೨', [{ text: '12' }]],
    ['q004', ' two  words ', [{ text: 'two words' }]],
    // A text that looks like a day is what the family said, and stays it.
    ['q004', '1990-03-05', [{ text: '1990-03-05' }]],
    ['q005', '1990-3-5', [{ day: '1990-03-05' }]],
    ['q005', '1990-3-', [{ text: '1990-3-' }]],
    ['birth', { age: 0 }, [{ age: 0 }]],
    ['birth', { birth_date: '1990-3-5' }, [{ day: '1990-03-05' }]],
    ['birth', typedBirth({ age: 12, birth_date: '1990-3-' }), [{ text: '1990-3-' }]],
    ['respondent', 'p1', [{ person: 'p1' }]],
    ['respondent', 'p2', []],
    ['q001', undefined, []],
    ['q002', [], []],
    ['q004', '  ', []],
  ])('%s: %j', (code, given, said) => expect(saying(code, given)).toEqual(said));

  it('is the options that were chosen, in the order of the form, also one that is retired', () => {
    const labels = (code: string, given: Answer) =>
      saying(code, given).map((said) => ('option' in said ? said.option.en : said));
    expect(labels('q002', ['none', 'bullock_cart', 'bicycle'])).toEqual([
      'Bicycle',
      'Bullock cart',
      'None',
    ]);
    expect(labels('q006', 'no')).toEqual(['No']);
  });
});
