/**
 * One synthetic household through the real screens, from Home to Home: which of the small flows
 * in this folder come one after another, and with what.
 */
import path from 'node:path';

import type { Place } from '@/services/record-store/types';

/** As the files of `tools/synthetic/` have it. */
export interface Household {
  readonly at_home: string;
  readonly place: Place;
  readonly answers: Readonly<Record<string, string | null>>;
  /** The card of each person. The first one is the head, whose name the form knows by then. */
  readonly people: readonly Card[];
  /** The number of the card of whoever answers. The head does where nothing is said. */
  readonly respondent?: number;
}
export type Card = Readonly<Record<string, string | Birth>>;
type Birth = { readonly age: number } | { readonly birth_date: string };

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
/** Those of a card, in its order. The head's has no name to give and no relation. */
export const ON_THE_CARD = [
  'name',
  'relation',
  'gender',
  'birth',
  'lives_where',
  'marital_status',
  'education',
  'studying',
  'study_class',
  'work',
  'own_mobile',
];
const TYPED = new Set(['sub_community_other', 'head_name', 'mobile', 'name', 'own_mobile']);
/** More than seven choices open as a list over the page. */
export const IN_A_LIST = new Set(['education', 'study_class', 'work']);

const OF_A_MAN = ['son', 'father', 'brother', 'son_in_law', 'grandson'];
const OF_A_WOMAN = ['daughter', 'mother', 'sister', 'daughter_in_law', 'granddaughter'];
/** The gender that the form chooses by itself when it hears the relation (PA-39). */
export function impliedGender(relation: Card[string] | undefined): string | null {
  if (OF_A_MAN.some((one) => one === relation)) return 'male';
  return OF_A_WOMAN.some((one) => one === relation) ? 'female' : null;
}

/**
 * How a question is come to, on this card or about the whole household: what is done there, given
 * the flows that answer it, of which there are none where the form has answered it already.
 */
export type Manner = (code: string, answering: readonly Flow[], card?: Card) => readonly Flow[];
/** To enter a household is only to answer. */
const onlyAnswering: Manner = (_code, answering) => answering;

export type Language = 'kn' | 'en';
/** What the places are called. */
export interface PlaceNames {
  /** In either language, as a pattern. */
  nameOf(id: string): string;
  /** In one of them, to be typed. */
  typedFor(id: string, language: Language): string;
}
/** A village by its name in the list of a taluk, and what it lies in. */
export const villageOf = (place: Place, names: PlaceNames, language: Language = 'kn') => ({
  VILLAGE: place.village_id,
  TYPED: names.typedFor(place.village_id, language),
  NAME: names.nameOf(place.village_id),
  HOBLI_NAME: names.nameOf(place.hobli_id),
});
/** The same from the district down. The hobli is chosen by nobody: the village brings it. */
export const levelsOf = (place: Place, names: PlaceNames, language?: Language) => ({
  DISTRICT: place.district_id,
  TALUK: place.taluk_id,
  ...villageOf(place, names, language),
});
/** The first household chooses from every list. After that the last place stands there already. */
function placeFlows(place: Place, before: Place | undefined, names: PlaceNames) {
  if (before === undefined) return [flow('place-new', levelsOf(place, names))];
  const kept = flow('place-kept', { NAME: names.nameOf(before.village_id) });
  if (place.village_id === before.village_id) return [kept];
  return [kept, flow('place-change', villageOf(place, names))];
}

export function answerFlow(code: string, answer: string | Birth): Flow {
  if (typeof answer !== 'string') return birthFlow(answer);
  if (TYPED.has(code)) return flow('type', { FIELD: `field-${code}`, TEXT: answer });
  if (code === 'relation') return flow('relation', { OPTION: answer });
  if (IN_A_LIST.has(code)) return flow('pick', { FIELD: `field-${code}`, OPTION: answer });
  return flow('choose', { CODE: code, OPTION: answer });
}
function birthFlow(birth: Birth): Flow {
  if ('age' in birth) return flow('type', { FIELD: 'age', TEXT: `${birth.age}` });
  const [YEAR = '', MONTH = '', DAY = ''] = birth.birth_date.split('-');
  return flow('date', { DAY, MONTH, YEAR });
}

/** The first card stands open. Each of the others is opened, and folds the one before. */
export function cardFlows(card: Card, at: number, manner = onlyAnswering): readonly Flow[] {
  const { name, relation } = card;
  const opened = at === 0 ? [] : [flow('card', { NUMBER: `${at + 1}`, NAME: `${name}` })];
  const asked = ON_THE_CARD.filter((code) => code !== 'name').flatMap((code) => {
    const answer = card[code];
    const isAnswered = code === 'gender' && answer === impliedGender(relation);
    const answering = answer === undefined || isAnswered ? [] : [answerFlow(code, answer)];
    return manner(code, answering, card);
  });
  return [...opened, ...asked];
}

export const nameOnCard = ({ answers, people }: Household, number: number): string =>
  `${number === 1 ? answers['head_name'] : people[number - 1]?.['name']}`;

export const agree = ({ at_home: atHome, answers }: Household) =>
  flow('agree', { AT_HOME: atHome, CONTACT: answers['consent_contact'] ?? '' });

/** From Household to Members with a family that a flow before this one may have saved already. */
export const toMembers = flow('to-members');

/**
 * From the page Place, with the place on it, to Review with every answer. A family that is new on
 * this phone is asked about by nobody.
 */
export function upToReview(
  household: Household,
  manner = onlyAnswering,
  onward = flow('go-on', { PAGE: 'members' }),
): readonly Flow[] {
  const { answers, people, respondent = 1 } = household;
  // The head stands there already.
  const answering =
    respondent === 1 ? [] : [flow('respondent', { NAME: nameOnCard(household, respondent) })];
  return [
    flow('go-on', { PAGE: 'household' }),
    ...QUESTIONS.flatMap((code) => {
      const answer = answers[code] ?? null;
      return manner(code, answer === null ? [] : [answerFlow(code, answer)]);
    }),
    onward,
    flow('type', { FIELD: 'people-count', TEXT: `${people.length}` }),
    ...people.flatMap((card, at) => cardFlows(card, at, manner)),
    flow('go-on', { PAGE: 'respondent' }),
    ...manner('respondent', answering),
    flow('go-on', { PAGE: 'review' }),
  ];
}

/** Home counts `count` families after it. */
export const throughTheForm = (
  household: Household,
  before: Place | undefined,
  count: number,
  names: PlaceNames,
): readonly Flow[] => [
  agree(household),
  ...placeFlows(household.place, before, names),
  ...upToReview(household),
  flow('save', { COUNT: `${count}` }),
];

/** Flows of `folder` as one run of Maestro. JSON is YAML too, and needs no quoting by hand. */
export const asOneRun = (appId: string, folder: string, flows: readonly Flow[]) => {
  const steps = flows.map(({ file, env }) => ({
    runFlow: { file: path.join(folder, file), ...(env === undefined ? {} : { env }) },
  }));
  return `appId: ${appId}\n---\n${JSON.stringify(steps, null, 2)}\n`;
};
