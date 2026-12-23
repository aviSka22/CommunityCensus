/** @jest-environment node */
import type { Answer } from '@/services/record-store/types';

import { ageOn, dayInIndia, dayOf } from './age';

/** As a draft holds it while both ways of answering are filled in. */
const both = (birth: object) => birth as Answer;

it.each([
  ['a stated age', { age: 7 }, '2027-03-08', 7],
  ['the day before the birthday', { birth_date: '2009-03-09' }, '2027-03-08', 17],
  ['the birthday', { birth_date: '2009-03-08' }, '2027-03-08', 18],
  ['the day after the birthday', { birth_date: '2009-03-07' }, '2027-03-08', 18],
  ['a birthday later in the year', { birth_date: '2009-12-31' }, '2027-03-08', 17],
  ['born today', { birth_date: '2027-03-08' }, '2027-03-08', 0],
  ['29 February, on 28 February of a common year', { birth_date: '2008-02-29' }, '2026-02-28', 17],
  ['29 February, on 1 March of a common year', { birth_date: '2008-02-29' }, '2026-03-01', 18],
  ['29 February, on 29 February', { birth_date: '2008-02-29' }, '2028-02-29', 20],
  ['more than a hundred years', { birth_date: '1920-01-01' }, '2027-03-08', 107],
  ['a date that is still to come', { birth_date: '2027-03-09' }, '2027-03-08', null],
  ['a part-filled date', { birth_date: '1990-3-' }, '2027-03-08', null],
  ['a day that does not exist', { birth_date: '1990-02-30' }, '2027-03-08', null],
  ['a date as it was typed', { birth_date: '1990-3-5' }, '2027-03-08', 37],
  ['a date and an age: the date', both({ birth_date: '1990-01-01', age: 12 }), '2027-03-08', 37],
  ['a part-filled date and an age', both({ birth_date: '1990-3-', age: 12 }), '2027-03-08', 12],
  ['a date to come and an age', both({ birth_date: '2030-01-01', age: 12 }), '2027-03-08', 12],
  ['nothing', undefined, '2027-03-08', null],
  ['an answer that was cleared', null, '2027-03-08', null],
])('%s', (_, birth, today, age) => expect(ageOn(birth, today)).toBe(age));

it.each([
  ['1990-3-5', '1990-03-05'],
  ['1990-03-05', '1990-03-05'],
  ['2024-2-29', '2024-02-29'],
  ['2023-2-29', null],
  ['1990-13-1', null],
  ['1990-0-1', null],
  ['1990-4-31', null],
  ['90-3-5', null],
  ['0000-1-1', null],
  ['1990-3-', null],
  ['--', null],
  ['', null],
])('the day %j is %j', (typed, day) => expect(dayOf(typed)).toBe(day));

it('counts the day in India, whatever the zone of the phone', () => {
  expect(dayInIndia(new Date('2027-03-07T18:29:59Z'))).toBe('2027-03-07');
  expect(dayInIndia(new Date('2027-03-07T18:30:00Z'))).toBe('2027-03-08');
});
