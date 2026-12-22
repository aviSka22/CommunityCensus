/** @jest-environment node */
import { comparisonKey } from './comparison-key';
import { toLatinDigits } from './digits';
import { normaliseForSave } from './normalise';

import shared from '../../../../../data/reference/text/comparison-key-v1.json';

describe('the comparison key', () => {
  it('has at least 30 vectors', () => {
    expect(shared.vectors.length).toBeGreaterThanOrEqual(30);
  });

  it.each(shared.vectors)('$note', ({ input, key }) => {
    expect(comparisonKey(input)).toBe(key);
    // The key of a key is itself, so it does not matter whether a text was a key already.
    expect(comparisonKey(key)).toBe(key);
  });

  it('never turns one script into the other', () => {
    for (const script of [/[\u0C80-\u0CFF]/, /[A-Za-z]/]) {
      for (const { input } of shared.vectors) {
        expect(script.test(comparisonKey(input))).toBe(script.test(input));
      }
    }
  });
});

describe('text at Save', () => {
  it.each([
    ['spaces at both ends', '  ರವಿ ಕುಮಾರ್ ', 'ರವಿ ಕುಮಾರ್'],
    ['doubled spaces', 'ರವಿ   ಕುಮಾರ್', 'ರವಿ ಕುಮಾರ್'],
    ['a tab, a line and a space that does not break', 'Ravi\t\n\u00a0Kumar', 'Ravi Kumar'],
    ['a vowel sign typed in two parts', 'ಕ\u0cc6\u0cc2ಪ್ಪ', 'ಕೊಪ್ಪ'],
    ['a joiner, which belongs to the word', 'ರಾಜ್\u200cಕುಮಾರ್', 'ರಾಜ್\u200cಕುಮಾರ್'],
    ['half of a character', 'Ravi\ud83d', 'Ravi\ufffd'],
    ['nothing but spaces', ' \u3000 ', ''],
  ])('%s', (_what, typed, saved) => {
    expect(normaliseForSave(typed)).toBe(saved);
    expect(normaliseForSave(saved)).toBe(saved);
  });
});

it.each([
  ['೧೨೩೪೫೬೭೮೯೦', '1234567890'],
  ['೦೧2೩', '0123'],
  ['ವಾರ್ಡ್ ೭', 'ವಾರ್ಡ್ 7'],
  ['42', '42'],
])('the digits of %s are stored as %s', (typed, stored) => {
  expect(toLatinDigits(typed)).toBe(stored);
});
