/** @jest-environment node */
import { isOld } from './draft-age';

const UPDATED = '2027-03-08T05:46:03Z';
const HOUR = 60 * 60 * 1000;
const after = (hours: number, ms = 0) => new Date(Date.parse(UPDATED) + hours * HOUR + ms);

it.each([
  ['just now', after(0), false],
  ['6 days and 23 hours ago', after(6 * 24 + 23), false],
  ['a moment less than 7 days ago', after(7 * 24, -1), false],
  ['7 days ago', after(7 * 24), true],
  ['a year ago', after(365 * 24), true],
  // The clock of the phone went back.
  ['tomorrow', after(-24), false],
])('a draft that was written in %s: old is said rightly', (_when, now, expected) => {
  expect(isOld({ updatedAt: UPDATED }, now)).toBe(expected);
});
