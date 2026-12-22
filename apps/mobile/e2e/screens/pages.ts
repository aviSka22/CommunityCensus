/**
 * The pages of the screenshot matrix (PA-52). A stage that adds a screen adds its lines here and
 * the screen itself in `src/dev/capture/screens.tsx`; the harness stays as it is.
 *
 * Plain values only: `tools/phone/screens` reads this file without the app.
 */
export interface Page {
  readonly screen: string;
  /**
   * `ready` is taken in all 16 cells; every other state in Kannada, Light, Extra large, and
   * `offline` on the small phone at 200 percent too.
   */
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
 * The app's own screens. A refused act stands beside its field on the ready screen, so it is a
 * fixture and is taken in all 16 cells too.
 */
const ownPages = (pages: readonly (readonly [string, Page['states'], string])[]): Page[] =>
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
  ...ownPages([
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
    // Home and the form (S07). The fixture of an error says what went wrong.
    ['home', ['ready', 'loading', 'error', 'offline'], 'many'],
    ['home', ['ready'], 'one'],
    ['home', ['empty'], 'none'],
    ['home', ['ready'], 'declined'],
    // How the sending goes (S09).
    ['home', ['ready'], 'sending'],
    ['home', ['ready'], 'sent'],
    ['home', ['ready'], 'failed'],
    ['home', ['ready'], 'sign-in'],
    ['low-space', ['ready'], 'default'],
    ['meeting', ['ready', 'offline'], 'new'],
    ['meeting', ['ready'], 'missing'],
    ['meeting', ['error'], 'not-started'],
    ['consent', ['ready', 'loading', 'offline'], 'new'],
    ['consent', ['ready'], 'missing'],
    ['consent', ['ready'], 'declined'],
    ['consent', ['error'], 'not-started'],
    ['consent', ['error'], 'not-erased'],
    ['place', ['ready', 'loading', 'offline'], 'new'],
    ['place', ['ready'], 'missing'],
    ['place', ['ready'], 'remembered'],
    ['place', ['error'], 'not-kept'],
    ['household', ['ready', 'loading', 'offline'], 'new'],
    ['household', ['ready'], 'missing'],
    ['household', ['ready'], 'changing'],
    ['household', ['error'], 'not-kept'],
    ['review', ['ready', 'loading', 'offline'], 'filled'],
    ['review', ['ready'], 'saving'],
    ['review', ['error'], 'full'],
    ['review', ['error'], 'not-saved'],
    ['saved', ['ready', 'offline'], 'default'],
  ]),
  {
    screen: 'sample',
    states: ['ready', 'loading', 'empty', 'error', 'offline', 'too_old'],
    fixture: 'default',
    leaders: true,
  },
];
