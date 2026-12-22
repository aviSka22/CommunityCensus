/**
 * The pages of the screenshot matrix (PA-52). A stage that adds a screen adds its lines here and
 * the screen itself in `src/dev/capture/screens.tsx`; the harness stays as it is.
 *
 * Plain values only: `tools/phone/screens` reads this file without the app.
 */
export interface Page {
  readonly screen: string;
  /** `ready` is taken in all 16 cells; every other state in Kannada, Light, Extra large. */
  readonly states: readonly ('ready' | 'loading' | 'empty' | 'error' | 'offline' | 'too_old')[];
  readonly fixture: string;
  /** A leaders' screen is also taken on the small phone, Extra large, Kannada. */
  readonly leaders: boolean;
  /** The faults that were planted to prove the probe. Every other page has none. */
  readonly planted?: true;
}

const galleryPage = (page: string): Page => ({
  screen: `gallery-${page}`,
  states: ['ready'],
  fixture: 'default',
  leaders: false,
});

export const PAGES: readonly Page[] = [
  { screen: 'planted', states: ['ready'], fixture: 'default', leaders: false, planted: true },
  ...[
    'foundations',
    'structure',
    'sheet',
    'dialog',
    'actions',
    'risky',
    'choices',
    'picker',
    'entry',
    'pin',
    'feedback',
    'records',
    'people',
    'map',
    'states',
    'formats',
    'layout',
  ].map(galleryPage),
  {
    screen: 'sample',
    states: ['ready', 'loading', 'empty', 'error', 'offline', 'too_old'],
    fixture: 'default',
    leaders: true,
  },
];
