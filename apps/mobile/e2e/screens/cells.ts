import type { Page } from './pages.ts';

/** One picture to take: a page in a state, in a language, a theme and a text size. */
export interface Shot {
  readonly page: Page;
  readonly state: Page['states'][number];
  readonly language: 'kn' | 'en';
  readonly theme: 'light' | 'dark';
  readonly textSize: 'normal' | 'large' | 'extraLarge';
  /** The phone's own text scale. */
  readonly phoneScale: 1 | 2;
}

/** The shape of a display, in the phone's own pixels. */
export interface Display {
  readonly width: number;
  readonly height: number;
  readonly density: number;
}

export interface Profile {
  readonly display: Display;
  /** Also takes pictures of what a page has below the display. */
  readonly toTheEnd?: true;
  readonly shots: (pages: readonly Page[]) => readonly Shot[];
}

const LANGUAGES = ['kn', 'en'] as const;
const THEMES = ['light', 'dark'] as const;
const TEXT_SIZES = ['normal', 'large', 'extraLarge'] as const;

const KANNADA_LARGEST = {
  language: 'kn',
  theme: 'light',
  textSize: 'extraLarge',
  phoneScale: 1,
} as const;

/** What every screen is made of, the form, whose words come from its own file, and what is marked. */
const isInEveryPlace = ({ screen, everywhere }: Page) =>
  everywhere === true || screen.startsWith('gallery-') || screen === 'form-preview';
const planted = (pages: readonly Page[]): Shot[] =>
  pages
    .filter((page) => page.planted)
    .map((page) => ({ page, state: 'ready', ...KANNADA_LARGEST }));

/** Every page in 16 cells, and its other states in one (design-system.md section 10). */
function matrix(pages: readonly Page[]): Shot[] {
  const real = pages.filter((page) => !page.planted);
  const cells = LANGUAGES.flatMap((language) =>
    THEMES.flatMap((theme) => [
      ...TEXT_SIZES.map((textSize) => ({ language, theme, textSize, phoneScale: 1 as const })),
      { language, theme, textSize: 'extraLarge' as const, phoneScale: 2 as const },
    ]),
  );
  return [
    ...planted(pages),
    ...real.flatMap((page) => cells.map((cell) => ({ page, state: 'ready' as const, ...cell }))),
    ...real.flatMap((page) =>
      page.states
        .filter((state) => state !== 'ready')
        .map((state) => ({ page, state, ...KANNADA_LARGEST })),
    ),
  ];
}

/** What is in every place in both languages, and what leaders use in Kannada; Extra large. */
function edges(pages: readonly Page[]): Shot[] {
  const real = pages.filter((page) => !page.planted);
  const ready = (page: Page, language: Shot['language']) =>
    ({ page, state: 'ready', ...KANNADA_LARGEST, language }) as const;
  return [
    ...planted(pages),
    ...real.filter((page) => isInEveryPlace(page) || page.leaders).map((page) => ready(page, 'kn')),
    ...real.filter(isInEveryPlace).map((page) => ready(page, 'en')),
  ];
}

/**
 * Every page that can be without a network, at 200 percent. On the small phone the strip that says
 * so is as high as the page.
 */
function offlineLargest(pages: readonly Page[]): Shot[] {
  return pages
    .filter((page) => page.states.includes('offline'))
    .map((page) => ({ page, state: 'offline', ...KANNADA_LARGEST, phoneScale: 2 }));
}

/** Kannada, Light, at Normal and at 200 percent: what the session opens and looks at. */
function look(pages: readonly Page[]): Shot[] {
  return pages
    .filter((page) => !page.planted)
    .flatMap((page) => [
      { page, state: 'ready', ...KANNADA_LARGEST, textSize: 'normal' } as const,
      { page, state: 'ready', ...KANNADA_LARGEST, phoneScale: 2 } as const,
    ]);
}

export const PROFILES = {
  /** 411 by 914 points. */
  phone: { display: { width: 1080, height: 2400, density: 420 }, shots: matrix },
  /** 320 by 568 points: the smallest phone that the app supports. */
  small: {
    display: { width: 640, height: 1136, density: 320 },
    shots: (pages) => [...edges(pages), ...offlineLargest(pages)],
  },
  /** 800 by 1280 points. */
  tablet: { display: { width: 1200, height: 1920, density: 240 }, shots: edges },
  /** 360 by 2560 points. Most pages end there, and the others are followed to their end. */
  look: { display: { width: 540, height: 3840, density: 240 }, toTheEnd: true, shots: look },
} as const satisfies Record<string, Profile>;

/** What the page writes to the phone's log, and the name of the picture. */
export const nameOf = ({ page, state, language, theme, textSize, phoneScale }: Shot): string =>
  [page.screen, state, page.fixture, language, theme, textSize, `${phoneScale * 100}`].join('.');

export const addressOf = (
  { page, state, language, theme, textSize }: Shot,
  scheme: string,
): string =>
  `${scheme}://capture?${new URLSearchParams({
    screen: page.screen,
    state,
    fixture: page.fixture,
    language,
    theme,
    textSize,
  }).toString()}`;

/** In the order in which the probe writes them (`LayoutProbe.tsx`). */
const COUNTS = ['clipped', 'small', 'broken', 'missing', 'astray'] as const;

/** What is wrong with a page, in words; null when nothing is. */
export function verdict(shot: Shot, counts: readonly number[]): string | null {
  if (counts.length !== COUNTS.length || counts.some((count) => !Number.isInteger(count))) {
    return `the probe wrote "${counts.join(' ')}"`;
  }
  if (shot.page.planted !== undefined) {
    const [counted, planted] = [counts.join(' '), shot.page.planted.join(' ')];
    return counted === planted ? null : `the probe counted ${counted} of the planted ${planted}`;
  }
  const wrong = COUNTS.flatMap((name, at) => (counts[at] === 0 ? [] : [`${name} ${counts[at]}`]));
  return wrong.length === 0 ? null : wrong.join(', ');
}
