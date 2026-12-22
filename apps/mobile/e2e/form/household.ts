/**
 * One synthetic household through the real screens, from Home to Home: which of the small flows
 * in this folder come one after another, and with what.
 */
import path from 'node:path';

import type { Place } from '@/services/record-store/types';

/** As `tools/synthetic/phase1-households-20.json` has it. */
export interface Household {
  readonly at_home: string;
  readonly place: Place;
  readonly answers: Readonly<Record<string, string | null>>;
  /** The card of each person. The first one is the head, whose name the form knows by then. */
  readonly people: readonly Card[];
}
export type Card = Readonly<Record<string, string | { readonly age: number }>>;

/** A flow of this folder, and what it is given. */
export interface Flow {
  readonly file: string;
  readonly env?: Readonly<Record<string, string>>;
}
export const flow = (name: string, env?: Flow['env']): Flow => ({
  file: `${name}.yaml`,
  ...(env === undefined ? {} : { env }),
});

/** The questions of the step Household in the order of the page: the flows scroll only down. */
export const QUESTIONS = [
  'sub_community',
  'sub_community_other',
  'head_name',
  'mobile',
  'ration_card',
  'income_band',
  'house_ownership',
  'house_type',
  'land',
];
const TYPED = new Set(['sub_community_other', 'head_name', 'mobile']);

/** Those of a card, which are left open there: the name, the relation and "lives here" stand. */
export const ON_THE_CARD = [
  'gender',
  'birth',
  'marital_status',
  'education',
  'studying',
  'study_class',
  'work',
];
/** More than seven choices open as a list over the page. */
export const IN_A_LIST = new Set(['education', 'study_class', 'work']);

/** The first household chooses each level. After that the last place stands there already. */
function placeFlows(place: Place, before: Place | undefined, nameOf: (id: string) => string) {
  const village = place.village_id;
  if (before === undefined) {
    const { district_id: DISTRICT, taluk_id: TALUK, hobli_id: HOBLI } = place;
    return [flow('place-new', { DISTRICT, TALUK, HOBLI, VILLAGE: village })];
  }
  const kept = flow('place-kept', { NAME: nameOf(before.village_id) });
  if (village === before.village_id) return [kept];
  return [kept, flow('place-change', { VILLAGE: village, NAME: nameOf(village) })];
}

function answerFlow(code: string, answer: string): Flow {
  if (TYPED.has(code)) return flow('type', { FIELD: `field-${code}`, TEXT: answer });
  if (IN_A_LIST.has(code)) return flow('pick', { FIELD: `field-${code}`, OPTION: answer });
  return flow('choose', { CODE: code, OPTION: answer });
}

/** The first card stands open. A household of the fixture has no other. */
function cardFlows(card: Card = {}): Flow[] {
  return ON_THE_CARD.flatMap((code) => {
    const answer = card[code];
    if (answer === undefined) return [];
    if (typeof answer === 'string') return [answerFlow(code, answer)];
    // The boxes of the date of birth stay empty.
    return [flow('type', { FIELD: 'age', TEXT: `${answer.age}` })];
  });
}

/** Home counts `count` families after it. */
export function throughTheForm(
  { at_home: atHome, place, answers, people }: Household,
  before: Place | undefined,
  count: number,
  nameOf: (id: string) => string,
): Flow[] {
  const given = QUESTIONS.flatMap((code) => {
    const answer = answers[code] ?? null;
    return answer === null ? [] : [answerFlow(code, answer)];
  });
  return [
    flow('agree', { AT_HOME: atHome, CONTACT: answers['consent_contact'] ?? '' }),
    ...placeFlows(place, before, nameOf),
    flow('go-on', { PAGE: 'household' }),
    ...given,
    flow('go-on', { PAGE: 'members' }),
    flow('type', { FIELD: 'people-count', TEXT: `${people.length}` }),
    ...cardFlows(people[0]),
    flow('go-on', { PAGE: 'respondent' }),
    // The head stands there already.
    flow('go-on', { PAGE: 'review' }),
    flow('save', { COUNT: `${count}` }),
  ];
}

/** Flows of `folder` as one run of Maestro. JSON is YAML too, and needs no quoting by hand. */
export const asOneRun = (appId: string, folder: string, flows: readonly Flow[]) => {
  const steps = flows.map(({ file, env }) => ({
    runFlow: { file: path.join(folder, file), ...(env === undefined ? {} : { env }) },
  }));
  return `appId: ${appId}\n---\n${JSON.stringify(steps, null, 2)}\n`;
};
