/** What Maestro does with the forms that are not saved (S13). */
import { asPattern, type Texts } from './enrol.ts';
import { MARKER } from './given.ts';
import { agree, flow, levelsOf, type Flow, type Household, type PlaceNames } from './household.ts';

/** `decline`: the family says No at once. Home counts as many as before, and has no 0. */
export const refusedAtOnce = (
  { place }: Household,
  count: number,
  names: PlaceNames,
): readonly Flow[] => [
  flow('decline', levelsOf(place, names)),
  count === 0 ? flow('holds-none') : flow('holds', { COUNT: `${count}` }),
];
/** Another one has agreed and said its name and its number, and there the app is left. */
export const withTheMarker = (household: Household, names: PlaceNames): readonly Flow[] => [
  flow('offline'),
  agree(household),
  flow('place', levelsOf(household.place, names)),
  flow('go-on', { PAGE: 'household' }),
  flow('type', { FIELD: 'field-head_name', TEXT: MARKER.name }),
  flow('type', { FIELD: 'field-mobile', TEXT: MARKER.mobile }),
];
/** Later the family does not agree after all. Its village stands there, and is confirmed. */
export const refusedAfterAll = ({ place }: Household, names: PlaceNames): readonly Flow[] => [
  flow('drafts'),
  flow('resume', { NUMBER: '1', PAGE: 'household' }),
  flow('leave', levelsOf(place, names)),
];

/**
 * Two of the twenty households, by their numbers, that the page `fill` of the test builds leaves
 * unfinished: the older one at the question for its name, and the newer one on a page behind it.
 */
export const TWO_LEFT = [
  { household: 0, until: 'household', at: 'head_name' },
  { household: 1, until: 'members' },
] as const;
/** By Maestro, where the driver cannot open a page itself. */
export const leftByMaestro = (): readonly Flow[] =>
  TWO_LEFT.map(({ household, ...left }) => {
    const how = Object.entries({ ...left, beside: 'yes' }).map((one) => one.join('='));
    return flow('filled', { FAMILY: `${household}`, HOW: how.join('&'), AT: left.until });
  });

const nameOf = ({ answers }: Household) => asPattern(`${answers['head_name']}`);
/** These stand under each other in the list. The first of them has the number `from`. */
const listed = (from: number, ...households: readonly Household[]) =>
  households.map((one, at) => flow('listed', { NUMBER: `${from + at}`, NAME: nameOf(one) }));
/** The question about the newest one names this family, and is answered. */
const asked = (NAME: string, ANSWER: 'keep' | 'discard') => [
  flow('ask-discard', { NUMBER: '1', NAME }),
  flow('answer-discard', { ANSWER }),
];

/** `resume-or-new`: Add household lists both, the newer one first. Start new begins one more. */
export const listedAndBegun = (older: Household, newer: Household): readonly Flow[] => [
  flow('drafts'),
  ...listed(1, newer, older),
  flow('start-new'),
];
/** Now there are three. Resume opens the one that is chosen, here the oldest. */
export const oldestResumed = (older: Household, newer: Household): readonly Flow[] => [
  flow('drafts'),
  ...listed(2, newer, older),
  flow('resume', { NUMBER: '3', PAGE: TWO_LEFT[0].until }),
  flow('headed', { NAME: nameOf(older) }),
];
/** Nothing is left behind. The question has words also for a family without a name yet. */
export function allDiscarded(older: Household, newer: Household, { text }: Texts): readonly Flow[] {
  const nameless = (['kn', 'en'] as const).map((language) =>
    asPattern(`${text('drafts.nameless', language).split('{{')[0]}`),
  );
  return [
    flow('drafts'),
    ...asked(`(${nameless.join('|')})`, 'discard'),
    ...[newer, older].flatMap((one) => [...listed(1, one), ...asked(nameOf(one), 'discard')]),
    flow('none-left'),
  ];
}

/** `discard`: with Keep both stand in the list as before. */
export const askedAndKept = (older: Household, newer: Household): readonly Flow[] => [
  flow('drafts'),
  ...listed(1, newer),
  ...asked(nameOf(newer), 'keep'),
  ...listed(1, newer, older),
];
/** With Discard the one that was named is gone, and the other one is the first. */
export const newerDiscarded = (older: Household, newer: Household): readonly Flow[] => [
  flow('drafts'),
  ...asked(nameOf(newer), 'discard'),
  ...listed(1, older),
];
export const lastDiscarded = (last: Household): readonly Flow[] => [
  flow('drafts'),
  ...asked(nameOf(last), 'discard'),
  flow('none-left'),
];
