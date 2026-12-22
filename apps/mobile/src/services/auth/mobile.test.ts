/** @jest-environment node */
import { tenDigits } from './mobile';

describe('a mobile number', () => {
  it.each([
    ['0912345678', '0912345678'],
    ['910912345678', '0912345678'],
    ['00912345678', '0912345678'],
    ['9112345678', '9112345678'],
  ])('%s is %s', (typed, number) => expect(tenDigits(typed)).toBe(number));

  it.each(['', '912345678', '1234567890123', '920912345678'])('%j is not one', (typed) =>
    expect(tenDigits(typed)).toBeNull(),
  );
});
