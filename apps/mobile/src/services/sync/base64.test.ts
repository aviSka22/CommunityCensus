import { fromBase64, toBase64 } from './base64';

const counting = (length: number) =>
  Uint8Array.from({ length }, (_, at) => (at * 37 + length) & 255);

describe('base64', () => {
  it('writes and reads bytes of every length as the engine of the tests does', () => {
    for (let length = 0; length < 300; length += 1) {
      const bytes = counting(length);
      const text = Buffer.from(bytes).toString('base64');
      expect(toBase64(bytes)).toBe(text);
      expect(fromBase64(text)).toEqual(bytes);
    }
  });

  it.each([
    ['a letter that is none', 'AB-_'],
    ['a space', 'AAAA AAAA'],
    ['a line feed at the end', 'AAAA\n'],
    ['no padding', 'AA'],
    ['too much padding', 'AAA=='],
    ['padding alone', '='],
    ['padding in the middle', 'AA==AAAA'],
    ['a letter too many', 'AAAAA'],
    // Its last letter holds bits that belong to no byte.
    ['a second way to write the same bytes', 'AB=='],
  ])('reads no %s', (_what, text) => {
    expect(fromBase64(text)).toBeNull();
  });
});
