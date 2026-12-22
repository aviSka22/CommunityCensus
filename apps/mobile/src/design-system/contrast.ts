import {
  colors,
  contrast,
  nonTextPairs,
  textPairs,
  type Pair,
  type Palette,
  type ThemeName,
} from './tokens.ts';

export interface PairResult extends Pair {
  readonly theme: ThemeName;
  readonly ratio: number;
  readonly needed: number;
}

/** Relative luminance, as WCAG 2.1 defines it, of a colour written as #RRGGBB. */
function luminance(hex: string): number {
  const [red, green, blue] = [1, 3, 5].map((at) => {
    const channel = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export function contrastRatio(one: string, other: string): number {
  const [darker, lighter] = [luminance(one), luminance(other)].sort((a, b) => a - b) as [
    number,
    number,
  ];
  return (lighter + 0.05) / (darker + 0.05);
}

/** Every declared pair, in both themes. */
export function measurePairs(palettes: Record<ThemeName, Palette> = colors): PairResult[] {
  const wanted = [
    ...textPairs.map((pair) => ({ ...pair, needed: contrast.text })),
    ...nonTextPairs.map((pair) => ({ ...pair, needed: contrast.nonText })),
  ];
  return (Object.keys(palettes) as ThemeName[]).flatMap((theme) =>
    wanted.map(({ front, back, needed }) => ({
      theme,
      front,
      back,
      needed,
      ratio: contrastRatio(palettes[theme][front], palettes[theme][back]),
    })),
  );
}
