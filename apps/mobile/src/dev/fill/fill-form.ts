import type { Collection } from '@/services/collection/fixed/flow';
import type { Answers, Place, YesOrNo } from '@/services/record-store/types';

import households from '../../../../../tools/synthetic/phase1-households-20.json';

export interface GivenHousehold {
  readonly atHome: YesOrNo;
  readonly place: Place;
  readonly answers: Answers;
}

export const HOUSEHOLDS_GIVEN = households.length;

/** Household `number` of the fixture `phase1-households-20`, from 0. It begins anew after the last. */
export function givenHousehold(number: number): GivenHousehold {
  const one = households[number % HOUSEHOLDS_GIVEN];
  if (one === undefined) throw new Error(`There is no household ${number}.`);
  return { atHome: one.at_home as YesOrNo, place: one.place, answers: one.answers as Answers };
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

/** Gives every answer of a household as a member does, up to Review. Only Save is left. */
export async function fillForm(form: Collection, household: GivenHousehold): Promise<Filled> {
  const { atHome, place, answers } = household;
  const isThis = () => {
    const now = form.state();
    return (
      now.stage === 'form' &&
      now.page === 'review' &&
      now.atHome === atHome &&
      isSame(now.place ?? {}, place) &&
      isSame(now.answers, answers)
    );
  };
  await form.start();
  if (form.state().page === 'review') return isThis() ? 'kept' : 'other';

  const give = (codes: readonly string[]) => {
    for (const code of codes) {
      const answer = answers[code];
      if (typeof answer !== 'string') continue;
      if (TYPED.has(code)) form.type(code, answer);
      else form.choose(code, answer);
    }
  };
  form.meetAt(atHome);
  await form.next();
  give(CONSENT);
  await form.next();
  form.choosePlace(place);
  await form.next();
  give(Object.keys(answers).filter((code) => !CONSENT.includes(code)));
  await form.next();
  return isThis() ? 'filled' : 'other';
}

const CONSENT: readonly string[] = ['consent_count', 'consent_contact'];
const TYPED = new Set(['sub_community_other', 'head_name', 'mobile']);
