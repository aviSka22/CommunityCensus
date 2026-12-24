import type { Collection, Page } from '@/services/collection';
import { isBehind, pageOf } from '@/services/collection/pages';
import { placeOf } from '@/services/places/place';
import type { Places } from '@/services/places/types';
import type { RecordStore } from '@/services/record-store/store';
import type { Answers, DraftPerson, Place, YesOrNo } from '@/services/record-store/types';

import five from '../../../../../tools/synthetic/family-of-five.json';
import sixteen from '../../../../../tools/synthetic/family-of-sixteen.json';
import households from '../../../../../tools/synthetic/phase1-households-20.json';

import { familyNumber } from './families';
import { givenIn } from './standing';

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
const HOUSEHOLDS = households.map(given);
const FAMILIES: Readonly<Record<string, GivenHousehold>> = {
  'family-of-five': given(five),
  'family-of-sixteen': given(sixteen),
};

/**
 * Household `number`, from 0: those of the fixture `phase1-households-20`, and then others like
 * them. With the number of households that a phone holds it is one that the phone does not know.
 */
export const givenHousehold = (number: number): GivenHousehold => familyNumber(number, HOUSEHOLDS);
/** `family-of-five`, or `family-of-five-7` for another one like it. Null where there is none. */
export function givenFamily(name: string): GivenHousehold | null {
  const [, family = '', number = '0'] = /^(.*?)(?:-(\d+))?$/.exec(name) ?? [];
  const one = FAMILIES[family];
  return one === undefined ? null : familyNumber(Number(number), [one]);
}

/**
 * `filled` now; `kept` when the form stood at Review already, with every answer of this household;
 * `known` when the app asks whether the phone holds this family already, and that is left standing;
 * `other` when something else stood there, or the form did not take the answers.
 */
export type Filled = 'filled' | 'kept' | 'known' | 'other';

const isSame = (one: object, other: object): boolean =>
  JSON.stringify(givenIn(one)) === JSON.stringify(givenIn(other));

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

/** How the form is left. With nothing said it stands at Review, with nothing to do but Save. */
export interface Left {
  /** At this page, with everything on it answered. */
  readonly until?: Page;
  /**
   * With this question as the one that was answered last, so that the form opens there again. On
   * the cards it is asked of the last person. At Review it is being changed, as by a tap on its line.
   */
  readonly at?: string;
  /** Beside the unfinished ones, and not in the newest of them. */
  readonly isNew?: boolean;
}

/**
 * Gives every answer of a household as a member does, page by page. Its village is one of the list
 * that the app of this checkout carries.
 */
export async function fillForm(
  form: Collection,
  places: Pick<Places, 'get'>,
  household: GivenHousehold,
  { until = 'review', at, isNew = false }: Left = {},
): Promise<Filled> {
  const { atHome, place, answers, people } = household;
  const { consent_count = null, consent_contact = null, ...ofTheFamily } = answers;
  const isOver = (page: Page) => !isBehind(page, until);
  const isThis = () => {
    const now = form.state();
    const { respondent, ...given } = now.answers;
    const asked = {
      ...(isOver('consent') ? { consent_count, consent_contact } : {}),
      ...(isOver('household') ? ofTheFamily : {}),
    };
    return (
      now.stage === 'form' &&
      now.page === until &&
      now.atHome === atHome &&
      (!isOver('place') || isSame(placeOf(now.place) ?? {}, place)) &&
      isSame(given, asked) &&
      (!isOver('members') || isThisFamily(now.persons, household)) &&
      (!isOver('respondent') || respondent === now.persons[0]?.id)
    );
  };
  await (isNew ? form.startNew() : form.start());
  // Once on a phone. It has to be allowed before, or the system's question stands over the form.
  if (form.state().stage === 'explaining') await form.askLocation();
  // An unfinished household stands in the list, the newest first.
  const [newest] = form.state().drafts;
  if (newest !== undefined) await form.resume(newest.id);
  if (form.state().page === 'review') return isThis() ? 'kept' : 'other';

  const give = (given: Answers, person: string | null = null) => {
    for (const [code, answer] of Object.entries(given)) {
      if (answer !== null) form.answer(code, answer, person);
    }
  };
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
      form.state().persons.forEach(({ id }, card) => give(people[card] ?? {}, id));
    },
  };
  for (let page: Page | null = null; page !== form.state().page; ) {
    page = form.state().page;
    on[page]?.();
    if (page !== until) await form.next();
    if (form.state().stage === 'duplicate') return 'known';
  }
  const filled = isThis() ? 'filled' : 'other';
  if (at !== undefined) answerLast(form, at);
  // All of it is written down when the flow goes on, which may end the app at once.
  await form.tryAgain();
  return filled;
}

/** Gives the answer to this question once more. */
function answerLast(form: Collection, code: string): void {
  const { definition, page, persons, answers } = form.state();
  const question = definition?.questions.find((one) => one.code === code);
  if (question === undefined) throw new Error('There is no such question.');
  const person = question.scope === 'member' ? persons.at(-1) : undefined;
  if (page === 'review') form.change(pageOf(question), code, person?.id ?? null);
  form.answer(code, (person?.answers ?? answers)[code] ?? null, person?.id ?? null);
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
