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
}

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

const answerFlow = (code: string, answer: string) =>
  TYPED.has(code)
    ? flow('type', { CODE: code, TEXT: answer })
    : flow('choose', { CODE: code, OPTION: answer });

/** Home counts `count` families after it. */
export function throughTheForm(
  { at_home: atHome, place, answers }: Household,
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
