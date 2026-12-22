import type { Collection } from '@/services/collection';
import type { Answers, DraftPerson, Place, YesOrNo } from '@/services/record-store/types';

import households from '../../../../../tools/synthetic/phase1-households-20.json';

export interface GivenHousehold {
  readonly atHome: YesOrNo;
  readonly place: Place;
  readonly answers: Answers;
  /** Each as their card asks for them. The first one is the head, whose name is known by then. */
  readonly people: readonly Answers[];
}

export const HOUSEHOLDS_GIVEN = households.length;

/** Household `number` of the fixture `phase1-households-20`, from 0. It begins anew after the last. */
export function givenHousehold(number: number): GivenHousehold {
  const one = households[number % HOUSEHOLDS_GIVEN];
  if (one === undefined) throw new Error(`There is no household ${number}.`);
  const { at_home: atHome, place, answers, people } = one;
  return { atHome: atHome as YesOrNo, place, answers: answers as Answers, people };
}

/**
 * `filled` now; `kept` when the form stood at Review already, with every answer of this household;
 * `other` when something else stood there, or the form did not take the answers.
 */
export type Filled = 'filled' | 'kept' | 'other';

const isSame = (one: object, other: object): boolean => {
  const given = (what: object) =>
    Object.entries(what)
      .filter(([, value]) => value !== null)
      .sort(([a], [b]) => (a < b ? -1 : 1));
  return JSON.stringify(given(one)) === JSON.stringify(given(other));
};

/** What the cards hold in the end: also what the form has written there itself. */
function isThisFamily(persons: readonly DraftPerson[], { answers, people }: GivenHousehold) {
  const known = [{ name: answers['head_name'] ?? null, relation: 'head' }];
  return (
    persons.length === people.length &&
    people.every((card, at) =>
      isSame(persons[at]?.answers ?? {}, { lives_where: 'here', ...known[at], ...card }),
    )
  );
}

/** Gives every answer of a household as a member does, up to Review. Only Save is left. */
export async function fillForm(form: Collection, household: GivenHousehold): Promise<Filled> {
  const { atHome, place, answers, people } = household;
  const isThis = () => {
    const now = form.state();
    const { respondent, ...given } = now.answers;
    return (
      now.stage === 'form' &&
      now.page === 'review' &&
      now.atHome === atHome &&
      isSame(now.place ?? {}, place) &&
      isSame(given, answers) &&
      respondent === now.persons[0]?.id &&
      isThisFamily(now.persons, household)
    );
  };
  await form.start();
  if (form.state().page === 'review') return isThis() ? 'kept' : 'other';

  const give = (given: Answers, person: string | null = null) => {
    for (const [code, answer] of Object.entries(given)) {
      if (answer !== null) form.answer(code, answer, person);
    }
  };
  const { consent_count = null, consent_contact = null, ...ofTheFamily } = answers;
  form.meetAt(atHome);
  await form.next();
  give({ consent_count, consent_contact });
  await form.next();
  form.choosePlace(place);
  await form.next();
  give(ofTheFamily);
  await form.next();
  form.setPeople(people.length);
  form.state().persons.forEach(({ id }, at) => give(people[at] ?? {}, id));
  await form.next();
  // Who is answering: the head stands there already.
  await form.next();
  return isThis() ? 'filled' : 'other';
}
