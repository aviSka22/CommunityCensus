/**
 * What the screens take of the form for a household. It becomes `index.ts` when the screens of S07
 * go, with `fixed/`. The app's one form is in `app-form.ts`, and stands in `CollectionProvider`.
 */
export { askedOn, AT_HOME, isRefused, PLACE, softIn } from './checks';
export { CollectionProvider, useCollection, useFlow } from './context';
export { MOST_PEOPLE } from './members';
export { pageOf, PAGES, stepNumber, stepOfPage, type Page } from './pages';
export { leftOut, whoCanAnswer } from './people';
export { MARKS, median, type Mark } from './timing';
export type { Collection, CollectionState, QuestionAt, Trouble } from './types';
