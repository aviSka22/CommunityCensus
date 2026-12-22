import { translate, type Language, type TextKey, type Words } from '../translate';

import { formatNumber } from './number';

export { formatNumber, toLatinDigits } from './number';

const INDIAN_TIME_MS = (5 * 60 + 30) * 60 * 1000;
const NOON = 12;

/** The app's own formats, never the phone's, so that every phone reads the same (ADR-0032). */
export interface Formatter {
  readonly number: (value: number) => string;
  /** The day of a moment, in India: "19 Dec 2026". */
  readonly date: (moment: Date) => string;
  /** "3:05 PM", in India. */
  readonly time: (moment: Date) => string;
  readonly dateTime: (moment: Date) => string;
  /** A day that is not a moment, such as a birthday, given as "2026-12-19". */
  readonly calendarDate: (day: string) => string;
}

export function formatterFor(language: Language): Formatter {
  const say = (words: Words) => translate(language, words);

  function dayMonthYear(year: number, month: number, day: number): string {
    const monthName = say(`format.month_${month}` as TextKey);
    return say({
      key: 'format.date',
      values: { day: String(day), month: monthName, year: String(year) },
    });
  }

  // Only the UTC parts of a shifted moment are read, so the phone's own zone changes nothing.
  const inIndia = (moment: Date) => new Date(moment.getTime() + INDIAN_TIME_MS);

  function date(moment: Date): string {
    const there = inIndia(moment);
    return dayMonthYear(there.getUTCFullYear(), there.getUTCMonth() + 1, there.getUTCDate());
  }

  function time(moment: Date): string {
    const there = inIndia(moment);
    const hours = there.getUTCHours();
    const minutes = String(there.getUTCMinutes()).padStart(2, '0');
    return say({
      key: hours < NOON ? 'format.time_am' : 'format.time_pm',
      values: { time: `${hours % NOON === 0 ? NOON : hours % NOON}:${minutes}` },
    });
  }

  return {
    number: formatNumber,
    date,
    time,
    dateTime: (moment) =>
      say({ key: 'format.date_time', values: { date: date(moment), time: time(moment) } }),
    calendarDate(day) {
      const [year, month, dayOfMonth] = day.split('-').map(Number) as [number, number, number];
      return dayMonthYear(year, month, dayOfMonth);
    },
  };
}
