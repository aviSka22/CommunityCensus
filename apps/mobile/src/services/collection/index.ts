/**
 * What the screens take of the form for a household. The app's one form is in `app-form.ts`, and
 * stands in `CollectionProvider`.
 */
export { askedOn, AT_HOME, isRefused, PLACE, softIn } from './checks';
export { CollectionProvider, useCollection, useFlow, useIsDeclined } from './context';
export { MOST_PEOPLE } from './members';
export { isBehind, pageOf, PAGES, stepNumber, stepOfPage, type Page } from './pages';
export { leftOut, whoCanAnswer } from './people';
export { MARKS, median, type Mark } from './timing';
export type { Alike, Collection, CollectionState, DraftLine, QuestionAt, Trouble } from './types';
