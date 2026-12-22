import type { TextKey, Words } from '@/i18n';
import type { Answers } from '@/services/record-store/types';

import codes from '../../../../../../data/reference/forms/core-codes-v1.json';

/**
 * The household part of master plan Part 7, written down here until the form comes as a versioned
 * definition (S10 to S12). Every record made on it says form 1 and notice 1.
 */
export const FORM_VERSION = 1;
export const NOTICE_VERSION = 1;

/** Where a member can stand in the form, in order. The meeting place opens the first step. */
export const PAGES = ['meeting', 'consent', 'place', 'household', 'review'] as const;
export type Page = (typeof PAGES)[number];
export const isPage = (name: string): name is Page => (PAGES as readonly string[]).includes(name);

/** What the header counts: "Step 2 of 4". */
export const STEPS = 4;
export const stepOf: Readonly<Record<Page, number>> = {
  meeting: 1,
  consent: 1,
  place: 2,
  household: 3,
  review: 4,
};

export type QuestionType =
  'yes_no' | 'single_choice' | 'sub_community' | 'name' | 'short_text' | 'mobile';

export interface Question {
  readonly code: string;
  readonly label: TextKey;
  readonly type: QuestionType;
  readonly required: boolean;
  readonly options: readonly string[];
  /** Asked only where an earlier question has this answer. */
  readonly askedWith: { readonly question: string; readonly option: string } | null;
}

/** The type, the options and the condition of a question have one home, the file of the codes. */
function question(code: string, required: boolean, label: TextKey): Question {
  const found = codes.questions.find((one) => one.code === code && one.scope === 'household');
  if (found === undefined) throw new Error(`No such question of a household: ${code}`);
  return {
    code,
    label,
    type: found.type as QuestionType,
    required,
    options: found.type === 'yes_no' ? ['yes', 'no'] : (found.options ?? []),
    askedWith: found.asked_with ?? null,
  };
}

export const COUNT = question('consent_count', true, 'consent.count');
export const CONTACT = question('consent_contact', true, 'consent.contact');
export const CONSENT: readonly Question[] = [COUNT, CONTACT];

/** Optional questions come last (PA-39). */
export const HOUSEHOLD: readonly Question[] = [
  question('sub_community', true, 'household.sub_community'),
  question('sub_community_other', true, 'household.other_name'),
  question('head_name', true, 'glossary.family_head'),
  question('mobile', true, 'glossary.mobile_number'),
  question('ration_card', true, 'household.ration_card'),
  question('income_band', false, 'household.income_band'),
  question('house_ownership', false, 'household.house_ownership'),
  question('house_type', false, 'household.house_type'),
  question('land', false, 'household.land'),
];

/** At their home, or somewhere else. A value of the visit, not a question of the form (PA-39). */
export const MEETING = [
  { id: 'yes', words: 'meeting.home' },
  { id: 'no', words: 'meeting.elsewhere' },
] as const;

export const isAsked = ({ askedWith }: Question, answers: Answers): boolean =>
  askedWith === null || answers[askedWith.question] === askedWith.option;

const NUMBERED = /^sc(\d{2})$/;

/** An option in words. The 26 names are not frozen yet (D4), so they have numbers. */
export function optionWords({ code, type }: Question, option: string): Words {
  if (type === 'yes_no') return option === 'yes' ? 'common.yes' : 'common.no';
  if (option === 'not_said') return 'glossary.not_said';
  const number = NUMBERED.exec(option)?.[1];
  if (number !== undefined)
    return { key: 'household.sub_community.numbered', values: { number: `${+number}` } };
  return `household.${code}.${option}` as TextKey;
}
