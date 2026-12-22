/** @jest-environment node */
import { complaints } from './lint-fixture';

describe('design rules', () => {
  it.each([
    ['hard-coded-text.tsx', [6, 7, 7], /language files/],
    ['colour-literal.tsx', [4, 4, 5], /tokens\.ts/],
    ['raw-font-size.tsx', [4, 4, 5, 5, 5], /tokens\.ts/],
    ['number-of-lines.tsx', [3], /never cut/],
    ['upper-casing.tsx', [3, 4], /harms Kannada/],
    ['bare-text.tsx', [1, 1], /AppText/],
    ['unnamed-picture.tsx', [4, 5], /accessibilityLabel/],
  ])('refuses %s', (fixture, lines, why) => {
    for (const asPath of ['src/screens/home/Example.tsx', 'src/design-system/components/Any.tsx']) {
      const found = complaints(fixture, asPath);
      expect(found.map(({ line }) => line)).toEqual(lines);
      for (const { ruleId, message } of found) {
        expect(ruleId).toBe('no-restricted-syntax');
        expect(message).toMatch(why);
      }
    }
  });

  it('accepts a component that keeps them', () => {
    expect(complaints('right-component.tsx', 'src/screens/home/Example.tsx')).toEqual([]);
  });
});
