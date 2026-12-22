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

/**
 * The screens before a member is in (S05). A refused act stands beside its field on the ready
 * screen, so it is a fixture and is taken in all 16 cells too.
 */
const entryPages = (pages: readonly (readonly [string, Page['states'], string])[]): Page[] =>
  pages.map(([screen, states, fixture]) => ({ screen, states, fixture, leaders: false }));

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
  ...entryPages([
    // The first gate (S06): its look, and what it says.
    ['encryption-gate', ['ready'], 'checking'],
    ['encryption-gate', ['ready'], 'no_cipher'],
    ['encryption-gate', ['ready'], 'no_answer'],
    ['encryption-gate', ['ready'], 'again'],
    ['encryption-gate', ['ready'], 'set_aside'],
    ['encryption-gate', ['ready'], 'newer'],
    ['welcome', ['ready'], 'default'],
    ['welcome', ['ready'], 'not-chosen'],
    ['mobile', ['ready', 'offline'], 'default'],
    ['mobile', ['ready'], 'refused'],
    ['mobile', ['ready'], 'sending'],
    ['otp', ['ready', 'offline'], 'default'],
    ['otp', ['ready'], 'checking'],
    ['otp', ['ready'], 'refused'],
    ['not-invited', ['ready'], 'default'],
  ]),
  {
    screen: 'sample',
    states: ['ready', 'loading', 'empty', 'error', 'offline', 'too_old'],
    fixture: 'default',
    leaders: true,
  },
];
