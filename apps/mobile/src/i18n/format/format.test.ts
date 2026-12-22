import vectors from './format-vectors.json';
import { formatterFor, formatNumber, toLatinDigits } from './index';

const LANGUAGES = ['en', 'kn'] as const;
const LOCAL_PARTS = [
  'getFullYear',
  'getMonth',
  'getDate',
  'getHours',
  'getMinutes',
  'getTimezoneOffset',
  'toLocaleString',
  'toLocaleDateString',
  'toLocaleTimeString',
] as const;

describe.each(LANGUAGES)('formats in %s', (language) => {
  const format = formatterFor(language);

  it.each(vectors.numbers as [number, string][])('%d is %s', (value, shown) => {
    expect(format.number(value)).toBe(shown);
  });

  it.each(vectors.moments)('$moment is shown in Indian time', ({ moment, date, time }) => {
    expect(format.date(new Date(moment))).toBe(date[language]);
    expect(format.time(new Date(moment))).toBe(time[language]);
    expect(format.dateTime(new Date(moment))).toBe(`${date[language]}, ${time[language]}`);
  });

  it.each(vectors.days)('$day is the same day on every phone', (vector) => {
    expect(format.calendarDate(vector.day)).toBe(vector[language]);
  });
});

it('asks the phone neither for its zone nor for its own formats', () => {
  const asked = LOCAL_PARTS.map((part) =>
    jest.spyOn(Date.prototype, part).mockImplementation(() => {
      throw new Error(`asked the phone: ${part}`);
    }),
  );
  const numberAsked = jest.spyOn(Number.prototype, 'toLocaleString');
  try {
    for (const { moment, date } of vectors.moments) {
      expect(formatterFor('en').dateTime(new Date(moment))).toContain(date.en);
    }
    expect(formatNumber(1234567)).toBe('12,34,567');
    expect(numberAsked).not.toHaveBeenCalled();
  } finally {
    for (const spy of [...asked, numberAsked]) spy.mockRestore();
  }
});

it.each(vectors.digits as [string, string][])('%s is stored as %s', (typed, stored) => {
  expect(toLatinDigits(typed)).toBe(stored);
});
