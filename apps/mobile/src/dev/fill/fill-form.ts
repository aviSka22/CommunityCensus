import type { Collection, Page } from '@/services/collection';
import { placeOf } from '@/services/places/place';
import type { Places } from '@/services/places/types';
import type { RecordStore } from '@/services/record-store/store';
import type { Answers, DraftPerson, Place, YesOrNo } from '@/services/record-store/types';

import five from '../../../../../tools/synthetic/family-of-five.json';
import sixteen from '../../../../../tools/synthetic/family-of-sixteen.json';
import households from '../../../../../tools/synthetic/phase1-households-20.json';

export interface GivenHousehold {
  readonly atHome: YesOrNo;
  readonly place: Place;
  readonly answers: Answers;
  /** Each as their card asks for them. The first one is the head, whose name is known by then. */
  readonly people: readonly Answers[];
}
/** As the files of `tools/synthetic/` have it. Who answers is left to the form. */
interface Fixture {
  readonly at_home: string;
  readonly place: Place;
  readonly answers: object;
  readonly people: readonly object[];
}

const given = ({ at_home: atHome, place, answers, people }: Fixture): GivenHousehold => ({
  atHome: atHome as YesOrNo,
  place,
  answers: answers as Answers,
  people: people as readonly Answers[],
});

export const HOUSEHOLDS_GIVEN = households.length;
export const FAMILY_OF_FIVE = given(five);
const FAMILIES: Readonly<Record<string, GivenHousehold>> = {
  'family-of-five': FAMILY_OF_FIVE,
  'family-of-sixteen': given(sixteen),
};

/** Household `number` of the fixture `phase1-households-20`, from 0. It begins anew after the last. */
export function givenHousehold(number: number): GivenHousehold {
  const one = households[number % HOUSEHOLDS_GIVEN];
  if (one === undefined) throw new Error(`There is no household ${number}.`);
  return given(one);
}
/** The family of the fixture that has this name, or null where there is none. */
export const givenFamily = (name: string): GivenHousehold | null => FAMILIES[name] ?? null;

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

/**
 * After a restart of the app Save asks once more about a family that is on the phone twice. The
 * households of the fixtures come again and again, and each is another family.
 */
async function passAgain(form: Collection): Promise<void> {
  form.change('household', 'mobile');
  await form.next();
  if (form.state().stage === 'duplicate') await form.passDuplicate();
}

/** Where the form is left: before anybody is asked for, with the cards, or with only Save to do. */
export type Until = 'household' | 'members' | 'review';

/**
 * Gives every answer of a household as a member does, page by page. Its village is one of the list
 * that the app of this checkout carries.
 */
export async function fillForm(
  form: Collection,
  places: Pick<Places, 'get'>,
  household: GivenHousehold,
  until: Until = 'review',
): Promise<Filled> {
  const { atHome, place, answers, people } = household;
  const isThis = () => {
    const now = form.state();
    const { respondent, ...given } = now.answers;
    return (
      now.stage === 'form' &&
      now.page === until &&
      now.atHome === atHome &&
      now.place !== null &&
      isSame(placeOf(now.place) ?? {}, place) &&
      isSame(given, answers) &&
      (until === 'household' || isThisFamily(now.persons, household)) &&
      (until !== 'review' || respondent === now.persons[0]?.id)
    );
  };
  await form.start();
  // Once on a phone. It has to be allowed before, or the system's question stands over the form.
  if (form.state().stage === 'explaining') await form.askLocation();
  // An unfinished household stands in the list, the newest first.
  const [newest] = form.state().drafts;
  if (newest !== undefined) await form.resume(newest.id);
  if (form.state().page === 'review') {
    if (isThis()) await passAgain(form);
    return isThis() ? 'kept' : 'other';
  }

  const give = (given: Answers, person: string | null = null) => {
    for (const [code, answer] of Object.entries(given)) {
      if (answer !== null) form.answer(code, answer, person);
    }
  };
  const { consent_count = null, consent_contact = null, ...ofTheFamily } = answers;
  const village = await places.get(place.village_id);
  if (village === null) return 'other';
  /** The other pages ask nothing that must be answered: who is answering stands there already. */
  const on: Partial<Record<Page, () => void>> = {
    meeting: () => form.meetAt(atHome),
    consent: () => give({ consent_count, consent_contact }),
    place: () => form.choosePlace(village),
    household: () => give(ofTheFamily),
    members() {
      form.setPeople(people.length);
      form.state().persons.forEach(({ id }, at) => give(people[at] ?? {}, id));
    },
  };
  for (let page: Page | null = null; page !== form.state().page;) {
    page = form.state().page;
    on[page]?.();
    if (page !== until) await form.next();
    if (form.state().stage === 'duplicate') await form.passDuplicate();
  }
  return isThis() ? 'filled' : 'other';
}

/**
 * The head is somebody else's relative now, so that nobody is the head, though the household still
 * has the name of one. No page lets a member do that, and Save has to refuse it all the same.
 */
export async function takeHeadAway(form: Collection, store: RecordStore): Promise<void> {
  await form.close();
  const [draft] = await store.listDrafts();
  if (draft === undefined) throw new Error('There is no unfinished form.');
  await store.updateDraft(draft.recordId, ({ answers, persons, ...content }) => ({
    ...content,
    answers: { ...answers, head_name: persons[0]?.answers['name'] ?? null },
    persons: persons.map(({ answers: own, ...person }, at) => ({
      ...person,
      answers: at === 0 ? { ...own, relation: 'other_relative' } : own,
    })),
  }));
  await form.resume(draft.recordId);
}
