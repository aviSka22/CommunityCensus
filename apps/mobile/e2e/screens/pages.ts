import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

type State = 'ready' | 'loading' | 'empty' | 'error' | 'offline' | 'too_old';

/**
 * The pages of the screenshot matrix (PA-52). A stage that adds a screen adds its lines here and
 * the screen itself in `src/dev/capture/screens.tsx`; the harness stays as it is.
 *
 * Nothing of the app is read here: `tools/phone/screens` reads this file without it.
 */
export interface Page {
  readonly screen: string;
  /**
   * The first is what the page is there for. That need not be its content: some are there for what
   * went wrong. It is taken in all 16 cells, and the session looks at it. Every other one is taken
   * in Kannada, Light, Extra large, and `offline` on the small phone at 200 percent too.
   */
  readonly states: readonly [State, ...State[]];
  readonly fixture: string;
  /** A leaders' screen is also taken on the small phone, Extra large, Kannada. */
  readonly leaders: boolean;
  /** One that a stage names is taken there and on the tablet, in both languages. */
  readonly everywhere?: true;
  /** What the probe must count where faults were planted to prove it. Every other page has none. */
  readonly planted?: readonly number[];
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
const ownPages = (
  pages: readonly (readonly [string, Page['states'], string, mark?: 'everywhere'])[],
): Page[] =>
  pages.map(([screen, states, fixture, mark]) => ({
    ...{ screen, states, fixture, leaders: false },
    ...(mark === undefined ? {} : { [mark]: true }),
  }));

/** The Form preview with one page of a form: a step of it, or all its lists (S11). */
const formPage = (fixture: string, more: Partial<Page> = {}): Page => ({
  screen: 'form-preview',
  states: ['ready'],
  fixture,
  leaders: false,
  ...more,
});

/**
 * The pages of every version of the form in the repository, whose folder is `root`: each step in
 * which it asks something, and its lists. So a form file that is new or changed is drawn with no
 * other change, and has to pass before it is published.
 */
export function formPages(root: string): Page[] {
  const folder = path.join(root, 'data/reference/forms');
  return readdirSync(folder)
    .filter((file) => /^form-v\d+\.json$/.test(file))
    .flatMap((file) => {
      const { questions } = JSON.parse(readFileSync(path.join(folder, file), 'utf8')) as {
        readonly questions: readonly { readonly scope: string; readonly step?: string }[];
      };
      const steps = questions.map(({ scope, step = 'household' }) =>
        scope === 'member' ? 'members' : step,
      );
      return [...new Set([...steps, 'options'])].map((page) =>
        formPage(`${path.basename(file, '.json')}-${page}`),
      );
    });
}

export const PAGES: readonly Page[] = [
  {
    screen: 'planted',
    states: ['ready'],
    fixture: 'default',
    leaders: false,
    planted: [1, 1, 1, 0, 0],
  },
  // A form with a word that no phone holds on one line.
  formPage('form-long-word-household', { planted: [0, 0, 1, 0, 0] }),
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
    'question',
    'soft_checks',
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
    ['welcome', ['ready'], 'default'],
    ['welcome', ['ready'], 'not-chosen'],
    ['mobile', ['ready', 'offline'], 'default'],
    ['mobile', ['ready'], 'refused'],
    ['mobile', ['ready'], 'sending'],
    ['otp', ['ready', 'offline'], 'default'],
    ['otp', ['ready'], 'checking'],
    ['otp', ['ready'], 'refused'],
    ['not-invited', ['ready'], 'default'],
    // Home, Sync details and Update (S18).
    ['home', ['ready', 'loading', 'offline'], 'many'],
    ['home', ['error'], 'many'],
    ['home', ['ready'], 'one'],
    ['home', ['empty'], 'none'],
    ['home', ['ready'], 'declined', 'everywhere'],
    ['home', ['ready'], 'sending'],
    ['home', ['ready'], 'sent'],
    ['home', ['ready'], 'attention'],
    ['home', ['ready'], 'others'],
    ['home', ['ready'], 'sign-in'],
    ['home', ['ready'], 'check-date'],
    ['home', ['ready'], 'update-available'],
    ['home', ['ready'], 'update-by-date'],
    ['home', ['too_old'], 'too-old'],
    ['sync-details', ['ready', 'loading', 'offline'], 'waiting'],
    ['sync-details', ['error'], 'unread'],
    ['sync-details', ['ready'], 'first'],
    ['sync-details', ['ready'], 'kept'],
    ['sync-details', ['ready'], 'all-sent'],
    ['sync-details', ['ready'], 'sending'],
    ['sync-details', ['ready'], 'busy'],
    ['sync-details', ['ready'], 'failed'],
    ['sync-details', ['ready'], 'sign-in'],
    ['sync-details', ['ready'], 'check-date'],
    ['update', ['ready', 'offline'], 'available'],
    ['update', ['ready'], 'required'],
    ['update', ['ready'], 'stopped'],
    ['update', ['ready'], 'newer'],
    ['update', ['ready'], 'no-store'],
    // The form (S12). The fixture of an error says what went wrong.
    ['low-space', ['ready'], 'default'],
    ['meeting', ['ready', 'offline'], 'new'],
    ['meeting', ['ready'], 'missing'],
    ['meeting', ['error'], 'not-started'],
    ['consent', ['ready', 'loading', 'offline'], 'new', 'everywhere'],
    ['consent', ['ready'], 'missing'],
    ['consent', ['ready'], 'agreed'],
    ['consent', ['ready'], 'declined'],
    ['consent', ['error'], 'not-kept'],
    // A family that declines, and the unfinished households (S13).
    ['declined', ['ready', 'loading', 'offline'], 'remembered', 'everywhere'],
    ['declined', ['ready'], 'new', 'everywhere'],
    ['declined', ['error'], 'not-noted'],
    // The list of places could not be read (S14).
    ['declined', ['error'], 'not-opened'],
    ['drafts', ['ready', 'loading', 'offline'], 'many', 'everywhere'],
    ['drafts', ['ready'], 'discard', 'everywhere'],
    ['drafts', ['ready'], 'discard-nameless', 'everywhere'],
    ['drafts', ['ready'], 'change'],
    ['drafts', ['too_old'], 'too-old'],
    ['drafts', ['error'], 'unread'],
    ['drafts', ['error'], 'not-discarded'],
    ['place', ['ready', 'loading', 'offline'], 'new'],
    ['place', ['ready'], 'missing'],
    ['place', ['ready'], 'remembered'],
    ['place', ['ready'], 'gone'],
    ['place', ['error'], 'not-kept'],
    ['place', ['error'], 'not-opened'],
    // The list that opens from a row (S14). `taluk` has found more than it shows.
    ['place-picker', ['ready', 'loading'], 'village'],
    ['place-picker', ['empty'], 'village'],
    ['place-picker', ['error'], 'village'],
    ['place-picker', ['ready'], 'taluk'],
    // Why the app asks for the location, and how it stands with it (S15).
    ['why-location', ['ready'], 'default'],
    ['location-status', ['ready', 'loading', 'offline'], 'try'],
    ['location-status', ['empty'], 'try'],
    ['location-status', ['error'], 'try'],
    ['location-status', ['empty'], 'elsewhere'],
    ['location-status', ['ready'], 'refused'],
    ['location-status', ['ready'], 'why-none'],
    ['location-status', ['ready'], 'why-refused'],
    ['household', ['ready', 'loading', 'offline'], 'new'],
    ['household', ['ready'], 'missing'],
    ['household', ['ready'], 'wrong'],
    ['household', ['ready'], 'changing'],
    ['household', ['error'], 'not-kept'],
    ['household', ['error'], 'answer-full'],
    // What stands between Next and the people where the family may be counted already (S15).
    ['possible-duplicate', ['ready', 'loading', 'offline'], 'one'],
    ['possible-duplicate', ['ready'], 'most'],
    ['possible-duplicate', ['ready'], 'counted'],
    ['possible-duplicate', ['error'], 'unsearched'],
    ['added', ['ready', 'loading', 'offline'], 'default'],
    ['added', ['error'], 'not-kept'],
    ['members', ['ready', 'loading', 'offline'], 'first'],
    ['members', ['ready'], 'open'],
    ['members', ['ready'], 'folded'],
    ['members', ['ready'], 'staying'],
    ['members', ['ready'], 'remove'],
    ['members', ['error'], 'not-kept'],
    ['respondent', ['ready', 'loading', 'offline'], 'head'],
    ['respondent', ['ready'], 'many'],
    ['respondent', ['ready'], 'children'],
    ['respondent', ['error'], 'not-kept'],
    ['review', ['ready', 'loading', 'offline'], 'filled'],
    ['review', ['ready'], 'saving'],
    ['review', ['ready'], 'asked'],
    ['review', ['ready'], 'passed'],
    ['review', ['error'], 'full'],
    ['review', ['error'], 'not-saved'],
    ['saved', ['ready', 'offline'], 'default'],
    ['saved', ['ready'], 'first'],
    ['saved', ['ready'], 'too-old'],
    // My entries, and the page of one household that is saved (S18).
    ['entries', ['ready', 'loading', 'offline', 'too_old'], 'mixed'],
    ['entries', ['empty', 'offline'], 'none'],
    ['entries', ['ready'], 'narrowed'],
    ['entries', ['ready', 'offline'], 'elsewhere'],
    ['entries', ['ready'], 'not-asked'],
    ['entries', ['error'], 'unread'],
    ['record', ['ready', 'loading', 'offline'], 'on-this-phone'],
    ['record', ['ready'], 'sending'],
    ['record', ['ready'], 'sent'],
    ['record', ['ready'], 'trimmed'],
    ['record', ['ready'], 'held'],
    ['record', ['ready'], 'stuck'],
    ['record', ['ready'], 'change-not-sent'],
    ['record', ['ready'], 'changing'],
    ['record', ['ready'], 'give-up'],
    ['record', ['empty'], 'not-here'],
    ['record', ['error'], 'unread'],
    // The other tab, with nothing in it yet, and Settings (S18).
    ['announcements', ['ready', 'offline'], 'none'],
    ['settings', ['ready', 'offline'], 'default'],
    ['language', ['ready', 'offline'], 'default'],
    ['language', ['ready'], 'not-kept'],
    ['theme-text-size', ['ready', 'offline'], 'default'],
    ['theme-text-size', ['ready'], 'not-kept'],
    // The app lock, by what the phone has, and the last step of a risky action (S19).
    ['unlock', ['ready', 'loading', 'offline'], 'phone'],
    ['unlock', ['ready'], 'not-unlocked'],
    ['unlock', ['ready', 'offline'], 'pin'],
    ['unlock', ['ready'], 'pin-wrong'],
    ['unlock', ['ready'], 'pin-wait'],
    ['unlock', ['ready', 'offline'], 'code'],
    ['unlock', ['error'], 'silent'],
    ['set-pin', ['ready', 'offline'], 'four'],
    ['set-pin', ['ready'], 'six'],
    ['set-pin', ['ready'], 'once-more'],
    ['set-pin', ['ready'], 'different'],
    ['set-pin', ['ready'], 'is-set'],
    ['set-pin', ['error'], 'not-kept'],
    ['app-lock', ['ready', 'loading', 'offline'], 'phone'],
    ['app-lock', ['ready'], 'pin'],
    ['app-lock', ['ready'], 'no-pin'],
    ['app-lock', ['ready', 'offline'], 'code'],
    ['app-lock', ['error'], 'silent'],
    ['confirm', ['ready'], 'pin'],
    ['confirm', ['ready'], 'pin-wrong'],
    ['confirm', ['ready'], 'pin-wait'],
    ['confirm', ['ready'], 'code'],
    ['confirm', ['ready'], 'silent'],
    ['confirm', ['ready'], 'no-answer'],
    ['confirm', ['ready'], 'sign-in-first'],
    ['confirm', ['ready'], 'set-pin-first'],
  ]),
  // Every type of question there is.
  formPage('form-all-types-household', { states: ['ready', 'offline'] }),
  formPage('form-all-types-members'),
  formPage('form-all-types-options'),
  {
    screen: 'sample',
    states: ['ready', 'loading', 'empty', 'error', 'offline', 'too_old'],
    fixture: 'default',
    leaders: true,
  },
];
