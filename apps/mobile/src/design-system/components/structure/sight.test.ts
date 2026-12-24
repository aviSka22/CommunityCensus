import { space } from '../../tokens';

import { placeFor } from './sight';

/** A question whose words are 50 high, with a line of 48 under them and then its field. */
const QUESTION = { top: 500, bottom: 667 };
const WRONG = { top: 558, bottom: 606 };
const WORDS = 500 - space.lg;
const LINE = 558 - space.sm;

describe('a page that shows a question with what is wrong with it', () => {
  it.each<[string, number, boolean, number | null]>([
    ['stands at the words of the question', 340, false, WORDS],
    ['also where there is room for the whole line and no more', 130, false, WORDS],
    ['goes on where the line would not stand whole', 129, false, WORDS + 1],
    ['shows the line from its beginning where it is higher than the page', 40, false, LINE],
    ['stands at the words also above an open keyboard, on a high phone', 440, true, WORDS],
    ['shows the line above the field on a small one', 84, true, LINE],
    ['also where only the line has room', 64, true, LINE],
    ['has no place where the line has no room above the keyboard', 63, true, null],
  ])('%s', (_what, height, isTypedInto, place) => {
    expect(placeFor(QUESTION, WRONG, height, isTypedInto)).toBe(place);
  });

  it('has the line whole in sight wherever that is possible', () => {
    for (const isTypedInto of [true, false]) {
      for (let words = 24; words < 300; words += 37) {
        for (let line = 24; line < 300; line += 24) {
          for (let height = 10; height < 400; height += 13) {
            const wrong = { top: 500 + words, bottom: 500 + words + line };
            const question = { top: 500, bottom: wrong.bottom + 61 };
            const place = placeFor(question, wrong, height, isTypedInto);
            if (line + 2 * space.sm > height) continue;
            expect(place).not.toBeNull();
            expect(place).toBeLessThanOrEqual(wrong.top - space.sm);
            expect(place! + height).toBeGreaterThanOrEqual(wrong.bottom + space.sm);
          }
        }
      }
    }
  });
});
