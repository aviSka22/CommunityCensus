import en from '@/i18n/en.json';
import kn from '@/i18n/kn.json';
import type { Answer, Person } from '@/services/record-store/types';
import { toLatinDigits } from '@/services/text/digits';
import { normaliseForSave } from '@/services/text/normalise';

import { ageOn, birthOrAgeOf, dayOf } from './age';
import type { FormDefinition, Option, Question, QuestionType } from './types';

/** Why an answer cannot stand as it is. The first two are values that the type cannot hold. */
export type FormatCode =
  'not_a_number' | 'not_a_date' | 'mobile_not_ten_digits' | 'date_in_future' | 'age_over_120';

export interface Read {
  /**
   * The answer as a record holds it, and null where none was given. What cannot stand is here as
   * it was typed, so that nothing that was typed is ever taken for no answer.
   */
  readonly answer: Answer;
  readonly wrong: FormatCode | null;
}

export interface Around {
  /** The day in India, "2026-12-22". */
  readonly today: string;
  readonly persons: readonly Person[];
}

/** One thing that an answer says, for whoever shows it in words. */
export type Said =
  | { readonly option: Option }
  | { readonly day: string }
  | { readonly age: number }
  /** The ID of somebody of the family. */
  | { readonly person: string }
  | { readonly text: string };

interface AnswerType {
  readonly read: (given: Answer, around: Around) => Read;
  /** What an answer says, where that is neither an option nor what was written, as it stands. */
  readonly says?: (answer: Answer) => Said;
  /** Each change of it is one tap, and not a key among others. */
  readonly isTapped?: true;
  /** What can be chosen, for the types that offer a choice of the form's own. */
  readonly options?: (definition: FormDefinition, question: Question) => readonly Option[];
}

const OLDEST = 120;
const TEN_DIGITS = /^\d{10}$/;

const fine = (answer: Answer): Read => ({ answer, wrong: null });
const typedText = (given: Answer): string =>
  typeof given === 'string' || typeof given === 'number' ? normaliseForSave(String(given)) : '';
/** The options that an answer holds: one, several or none. */
export function chosenIn(given: Answer | undefined): readonly string[] {
  if (typeof given === 'string') return [given];
  return typeof given === 'object' && given !== null && 'length' in given ? given : [];
}

const oneCode: AnswerType['read'] = (given) => fine(chosenIn(given)[0] || null);
const text: AnswerType['read'] = (given) => fine(typedText(given) || null);

function readDay(typed: string, today: string): Read {
  const day = dayOf(typed);
  if (day === null) return { answer: typed, wrong: 'not_a_date' };
  return { answer: day, wrong: day > today ? 'date_in_future' : null };
}

const tooOld = (years: number | null) =>
  years !== null && years > OLDEST ? ('age_over_120' as const) : null;

/** What stands in the boxes of the date counts, once one of them is filled in. */
function readBirth(given: Answer, { today }: Around): Read {
  const { birth_date: typed, age } = birthOrAgeOf(given);
  if (typed === undefined) {
    return age === undefined ? fine(null) : { answer: { age }, wrong: tooOld(age) };
  }
  const { answer, wrong } = readDay(typed, today);
  if (wrong !== null || typeof answer !== 'string') return { answer: given, wrong };
  return { answer: { birth_date: answer }, wrong: tooOld(ageOn(given, today)) };
}

/** A day that is not a real one says what was typed. */
const sayDay = (typed: string): Said => (dayOf(typed) === null ? { text: typed } : { day: typed });
function sayBirth(answer: Answer): Said {
  const { birth_date: typed, age = 0 } = birthOrAgeOf(answer);
  return typed === undefined ? { age } : sayDay(typed);
}

const listed = (_definition: FormDefinition, question: Question) => question.options ?? [];
const YES_OR_NO: readonly Option[] = [
  { code: 'yes', kn: kn['common.yes'], en: en['common.yes'] },
  { code: 'no', kn: kn['common.no'], en: en['common.no'] },
];

/**
 * What each type of question makes of what was typed or tapped. This table and `QuestionField`,
 * which draws a question, are the only places that know the types apart (S11).
 */
const ANSWER_TYPES: Readonly<Record<QuestionType, AnswerType>> = {
  single_choice: { read: oneCode, options: listed, isTapped: true },
  yes_no: { read: oneCode, options: () => YES_OR_NO, isTapped: true },
  sub_community: { read: oneCode, options: ({ lists }) => lists.sub_community, isTapped: true },
  multi_choice: {
    isTapped: true,
    read: (given) => {
      const chosen = [...new Set(chosenIn(given))].sort();
      return fine(chosen.length === 0 ? null : chosen);
    },
    options: listed,
  },
  short_text: { read: text },
  name: { read: text },
  number: {
    read: (given) => {
      const typed = toLatinDigits(typedText(given));
      if (typed === '') return fine(null);
      const value = Number(typed);
      return /^\d+$/.test(typed) && Number.isSafeInteger(value)
        ? fine(value)
        : { answer: given, wrong: 'not_a_number' };
    },
  },
  mobile: {
    read: (given) => {
      const typed = toLatinDigits(typedText(given));
      if (typed === '') return fine(null);
      return { answer: typed, wrong: TEN_DIGITS.test(typed) ? null : 'mobile_not_ten_digits' };
    },
  },
  date: {
    read: (given, { today }) => {
      const typed = typedText(given);
      return typed === '' ? fine(null) : readDay(typed, today);
    },
    says: (day) => sayDay(String(day)),
  },
  birth_or_age: { read: readBirth, says: sayBirth },
  // A person who is not in the family any more does not answer for it.
  member_ref: {
    isTapped: true,
    read: (given, { persons }) =>
      fine(persons.find(({ id }) => id === chosenIn(given)[0])?.id ?? null),
    says: (person) => ({ person: String(person) }),
  },
};

export const readAnswer = (question: Question, given: Answer | undefined, around: Around): Read =>
  ANSWER_TYPES[question.type].read(given ?? null, around);

/** A mobile number as a record holds it, or null for what is not one, or not one yet. */
export function mobileIn(given: Answer | undefined): string | null {
  const { answer, wrong } = ANSWER_TYPES.mobile.read(given ?? null, { today: '', persons: [] });
  return wrong === null && typeof answer === 'string' ? answer : null;
}

/** Every option of a question, the retired ones too. */
export const optionsOf = (definition: FormDefinition, question: Question): readonly Option[] =>
  ANSWER_TYPES[question.type].options?.(definition, question) ?? [];

/** What an answer says, in the order of the form, and nothing where none was given. */
export function saidBy(
  definition: FormDefinition,
  question: Question,
  given: Answer | undefined,
  around: Around,
): readonly Said[] {
  const { options, says = (answer) => ({ text: String(answer) }) } = ANSWER_TYPES[question.type];
  const { answer } = readAnswer(question, given, around);
  if (answer === null) return [];
  if (options === undefined) return [says(answer)];
  const chosen = chosenIn(answer);
  return options(definition, question)
    .filter(({ code }) => chosen.includes(code))
    .map((option) => ({ option }));
}

/** Whether the answer is chosen with a tap, and not typed. The draft keeps a tap at once. */
export const isTapped = ({ type }: Question): boolean => ANSWER_TYPES[type].isTapped === true;

/** Whether a question of this type carries its own options in the form file. */
export const listsOptions = (type: QuestionType): boolean => ANSWER_TYPES[type].options === listed;
