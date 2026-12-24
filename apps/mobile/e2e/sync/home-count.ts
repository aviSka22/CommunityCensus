/** The flow `home-count` of S18: what Home counts, beside what the database of the phone holds. */
import { flow, type Flow } from '../form/household.ts';

/** So many households wait, and the server has so many. */
export const counts = (waiting: number, received: number): Flow =>
  flow('counts', {
    ALL: `${waiting + received}`,
    WAITING: `${waiting}`,
    RECEIVED: `${received}`,
    LINE: waiting === 0 ? 'All sent.*' : `${waiting} famil(y|ies) not yet sent.*`,
  });

/** The first households of the fixture, each saved with the button that a member presses. */
export const save = (many: number): readonly Flow[] =>
  Array.from({ length: many }, (_, number) => [
    flow('../form/filled', { FAMILY: `${number}`, HOW: 'until=review', AT: 'review' }),
    flow('../form/save', { COUNT: `${number + 1}` }),
  ]).flat();

/** The third one has no card. A member then goes back to Home from its page. */
export const changeTheNewest: readonly Flow[] = [
  flow('change-saved', { CODE: 'ration_card', PAGE: 'household', ANSWER: 'apl' }),
  flow('back-home'),
];
