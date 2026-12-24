import type { LocationRule } from '@/services/record-store/types';

/** What the server has told this phone: by the ID of the state, and of districts. */
export type Rules = ReadonlyMap<string, LocationRule>;

/** Its rule is that of every district without one. The ID is in data/reference/places. */
export const STATE_ID = 'f0cc45f2-f0e9-476e-842d-8a50f5036b3f';

/** Null where no district is chosen yet. A phone that was told nothing tries (D13). */
export const ruleFor = (rules: Rules, districtId: string | null): LocationRule =>
  rules.get(districtId ?? STATE_ID) ?? rules.get(STATE_ID) ?? 'try';

/** No household of this phone would be looked for, so nobody has to allow it. */
export const isOffEverywhere = (rules: Rules): boolean =>
  ruleFor(rules, null) === 'off' && [...rules.values()].every((rule) => rule === 'off');
