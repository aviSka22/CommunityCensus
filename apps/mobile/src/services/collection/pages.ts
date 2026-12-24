import { STEPS, type Question, type Step } from '@/services/form-engine';

/** Where a member can stand in the form, in order, and the step that the header counts. */
const STEP_OF = {
  meeting: 'consent',
  consent: 'consent',
  place: 'place',
  household: 'household',
  /** The questions of the household that the data team added. Left out where nothing is asked. */
  added: 'household',
  members: 'members',
  /** Who is answering. */
  respondent: 'members',
  review: 'review',
} as const satisfies Readonly<Record<string, Step>>;

export type Page = keyof typeof STEP_OF;
export const PAGES = Object.keys(STEP_OF) as readonly Page[];
export const isPage = (name: string): name is Page => Object.hasOwn(STEP_OF, name);
/** Whether a page comes later in the form than another one. */
export const isBehind = (page: Page, other: Page): boolean =>
  PAGES.indexOf(page) > PAGES.indexOf(other);
export const stepOfPage = (page: Page): Step => STEP_OF[page];
/** "Step 3 of 5". `STEPS.length` is the five. */
export const stepNumber = (page: Page): number => STEPS.indexOf(STEP_OF[page]) + 1;

/** The page that asks a question. Each question of the form stands on exactly one. */
export function pageOf({ scope, step = 'household', core }: Question): Page {
  if (scope === 'member') return 'members';
  if (step === 'members') return 'respondent';
  if (step === 'household') return core ? 'household' : 'added';
  return step;
}
