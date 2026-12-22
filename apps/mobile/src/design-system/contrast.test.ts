/** @jest-environment node */
import { contrastRatio, measurePairs } from './contrast';
import { colors } from './tokens';

describe('contrast', () => {
  it('is measured as WCAG defines it', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#767676', '#FFFFFF')).toBeCloseTo(4.54, 2);
    expect(contrastRatio('#FFFFFF', '#767676')).toBe(contrastRatio('#767676', '#FFFFFF'));
  });

  it('is enough for all 18 pairs in both themes', () => {
    const results = measurePairs();
    expect(results).toHaveLength(36);
    expect(results.filter(({ needed }) => needed === 4.5)).toHaveLength(32);
    expect(results.filter(({ ratio, needed }) => ratio < needed)).toEqual([]);
  });

  it('is found to be too low when a colour is', () => {
    const faded = { ...colors, light: { ...colors.light, textSecondary: '#8A8A8A' } };
    const low = measurePairs(faded).filter(({ ratio, needed }) => ratio < needed);
    expect(low.map(({ theme, front, back }) => [theme, front, back])).toEqual([
      ['light', 'textSecondary', 'background'],
      ['light', 'textSecondary', 'surface'],
    ]);
  });
});
