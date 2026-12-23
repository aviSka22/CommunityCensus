/** What Maestro does with the forms that are not saved (S13). */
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
