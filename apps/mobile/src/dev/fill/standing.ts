import type { CollectionState } from '@/services/collection';
import { PLACE } from '@/services/collection/checks';
import { placeOf } from '@/services/places/place';
import type { Answers } from '@/services/record-store/types';

import { shortHash } from '../hash';

/** What was given, in the order of the names. What was taken back again was not given. */
export const givenIn = (what: object | null) =>
  Object.entries(what ?? {})
    .filter(([, value]) => value !== null)
    .sort(([a], [b]) => (a < b ? -1 : 1));

type Given = Pick<CollectionState, 'atHome' | 'place' | 'answers' | 'persons'>;
const hashOf = ({ atHome, place, answers, persons }: Given): string =>
  shortHash(
    JSON.stringify([
      atHome,
      // A place that is half chosen was not given: the draft has none then.
      givenIn(placeOf(place)),
      givenIn(answers),
      persons.map((one) => [one.id, givenIn(one.answers)]),
    ]),
  );
/** A hash of everything that was given in a form, for a driver that asks whether it is all there. */
export const everythingIn = (state: CollectionState): string => hashOf(state);

/** The place is no question of the form, and its page asks nothing else. */
const questionOf = ({ page, look }: CollectionState) =>
  look ?? (page === 'place' ? { at: PLACE, person: null } : null);

/**
 * Where an open form stands, in five words: its page, the question that was answered last, the card
 * of its person, a hash of everything that was given, and one of everything but the answer to that
 * question. So a driver can tell whether a form is as it was, and whether only that answer differs
 * (S13). `-` stands for a question of the household, and for none.
 */
export function standingOf(state: CollectionState): string {
  const { page, place, answers, persons } = state;
  const question = questionOf(state);
  const without = (from: string | null, given: Answers): Answers =>
    question?.person === from ? { ...given, [question.at]: null } : given;
  const others = {
    ...state,
    place: question?.at === PLACE ? null : place,
    answers: without(null, answers),
    persons: persons.map((one) => ({ ...one, answers: without(one.id, one.answers) })),
  };
  const card = persons.findIndex(({ id }) => id === question?.person) + 1;
  return [
    page,
    question?.at ?? '-',
    card === 0 ? '-' : `${card}`,
    hashOf(state),
    hashOf(others),
  ].join(' ');
}
