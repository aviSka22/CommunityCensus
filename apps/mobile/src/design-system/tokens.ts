/**
 * The named values of docs/architecture/design-system.md, sections 1 to 3. The document is the
 * source; tokens.test.ts fails when the two differ. Nothing else in the app writes a colour, a
 * size or a gap (a lint rule sees to it).
 */
export const colors = {
  light: {
    background: '#FFFFFF',
    surface: '#F4F6F8',
    text: '#14181D',
    textSecondary: '#434B55',
    /** Lines and control outlines only, never text. */
    border: '#737C88',
    brand: '#0B4F8A',
    success: '#17663A',
    waiting: '#8A4B00',
    error: '#A8201A',
    /** The screen behind an open sheet. Nothing is written on it. */
    dimmed: '#14181D99',
  },
  dark: {
    background: '#101418',
    surface: '#1B2127',
    text: '#EEF1F4',
    textSecondary: '#B7C0CA',
    border: '#8792A0',
    brand: '#8FC1F2',
    success: '#7FD6A0',
    waiting: '#F3C26B',
    error: '#F5A9A3',
    dimmed: '#000000B3',
  },
} as const;

export type ThemeName = keyof typeof colors;
export type ColorJob = keyof (typeof colors)['light'];
export type Palette = Readonly<Record<ColorJob, string>>;

export const TEXT_TONES = [
  'text',
  'textSecondary',
  'brand',
  'success',
  'waiting',
  'error',
] as const satisfies readonly ColorJob[];
export const FILLS = [
  'brand',
  'success',
  'waiting',
  'error',
] as const satisfies readonly ColorJob[];
const GROUNDS = ['background', 'surface'] as const satisfies readonly ColorJob[];

export type TextTone = (typeof TEXT_TONES)[number];
export type Fill = (typeof FILLS)[number];

export interface Pair {
  readonly front: ColorJob;
  readonly back: ColorJob;
}

/** The only pairs that a component may use. */
export const textPairs: readonly Pair[] = [
  ...TEXT_TONES.flatMap((front) => GROUNDS.map((back) => ({ front, back }))),
  ...FILLS.map((back) => ({ front: 'background' as const, back })),
];
export const nonTextPairs: readonly Pair[] = GROUNDS.map((back) => ({ front: 'border', back }));
export const contrast = { text: 4.5, nonText: 3 } as const;

/** One family for both languages: Noto Sans Kannada holds the Latin letters too (ADR-0033). */
export const fontFamily = {
  regular: 'NotoSansKannada-Regular',
  semibold: 'NotoSansKannada-SemiBold',
} as const;

export const type = {
  title: { size: 22, weight: 'semibold' },
  heading: { size: 18, weight: 'semibold' },
  body: { size: 16, weight: 'regular' },
  label: { size: 16, weight: 'regular' },
  labelStrong: { size: 16, weight: 'semibold' },
  question: { size: 18, weight: 'regular' },
} as const satisfies Record<string, { size: number; weight: keyof typeof fontFamily }>;
export const lineHeight = 1.5;

export type TextRole = keyof typeof type;

export const scale = {
  normal: 1,
  large: 1.15,
  extraLarge: 1.3,
  /** The in-app choice times the phone's own scale stops here. */
  maxTotal: 2,
  /** The words of the tab bar and the top bar stop here, and wrap to two lines. */
  maxBars: 1.3,
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const size = { touchMin: 48, touchGap: 8, choiceRow: 56, icon: 24 } as const;
export const shape = { radius: 8, border: 1 } as const;
export const motion = { ms: 150 } as const;

export const layout = {
  screenEdge: 16,
  questionGap: 24,
  minWidth: 320,
  minHeight: 568,
  columnMax: 600,
} as const;
