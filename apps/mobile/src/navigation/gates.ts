import type { Protection } from '@/services/local-store';

/** What the start-up gates look at. A stage that opens a gate of its own adds what it needs. */
export interface StartState {
  readonly protection: Protection;
  readonly memberId: string | null;
  /** Whether a newer app is to be told of (`update-gate.tsx`). */
  readonly updateNotice: 'looking' | 'due' | 'passed';
}

/**
 * `welcome` is a screen of `app/(entry)/`. The encryption gate and the update notice stand in place
 * of all screens. At `looking` the picture of the start stays.
 */
export type Stop = 'encryption' | 'welcome' | 'looking' | 'update';

/** Lets the member pass, or names the screen that comes first. */
type Gate = (state: StartState) => Stop | null;

const passes: Gate = () => null;

/**
 * The gates in their fixed order (screen-map, "Start-up gates"). No app lock stands among them
 * (PA-36). Signed in means that this phone has a member: a session that ended stops only what
 * needs the server, never collecting.
 */
export const GATES = {
  encryption: ({ protection }) => (protection === 'open' ? null : 'encryption'),
  signedIn: ({ memberId }) => (memberId === null ? 'welcome' : null),
  onboardingDone: passes, // S25
  updateNotice({ updateNotice }) {
    if (updateNotice === 'passed') return null;
    return updateNotice === 'due' ? 'update' : 'looking';
  },
} as const satisfies Readonly<Record<string, Gate>>;

/** The first gate that does not let the member pass, or null: the app opens. */
export function firstStop(state: StartState): Stop | null {
  for (const gate of Object.values<Gate>(GATES)) {
    const stop = gate(state);
    if (stop !== null) return stop;
  }
  return null;
}
