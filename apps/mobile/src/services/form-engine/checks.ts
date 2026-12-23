import type { TextKey, Words } from '@/i18n/translate';
import type { Answers, Person } from '@/services/record-store/types';
import { comparisonKey } from '@/services/text/comparison-key';
import { normaliseForSave } from '@/services/text/normalise';

import { ageOn } from './age';
import { readAnswer, type Around, type FormatCode } from './answer-types';
import { ADULT, headOf } from './presets';
import { CORE, STEPS, type FormDefinition, type Given, type Question, type Step } from './types';
import { buildView, type View } from './view';

/** Keeps the member from going on. */
export type HardCode = 'mandatory_missing' | 'no_head' | FormatCode;
/** Is asked about once, and passed with one tap. It then goes into the record as a flag. */
export type SoftCode = 'family_over_15' | 'head_under_18' | 'same_name_twice' | 'mobile_on_phone';

const WORDS: Readonly<Record<HardCode | SoftCode, TextKey>> = {
  mandatory_missing: 'check.hard.mandatory_missing',
  no_head: 'check.hard.no_head',
  not_a_number: 'check.hard.not_a_number',
  not_a_date: 'check.hard.not_a_date',
  mobile_not_ten_digits: 'check.hard.mobile_not_ten_digits',
  date_in_future: 'check.hard.date_in_future',
  age_over_120: 'check.hard.age_over_120',
  family_over_15: 'check.soft.family_over_15',
  head_under_18: 'check.soft.head_under_18',
  same_name_twice: 'check.soft.same_name_twice',
  mobile_on_phone: 'check.soft.mobile_on_phone',
};

interface AProblem {
  /** The code of the question that it stands beside. */
  readonly question: string;
  /** The ID of the person whose question it is; null for a question of the household. */
  readonly person: string | null;
  /** What to show. It can hold a name: only the codes of a problem may be logged. */
  readonly words: Words;
}
export interface HardProblem extends AProblem {
  readonly kind: 'hard';
  readonly code: HardCode;
}
export interface SoftProblem extends AProblem {
  readonly kind: 'soft';
  readonly code: SoftCode;
  /** The answers that raised it. A problem that was passed comes back only when they change. */
  readonly about: string;
}
/** Each list is in the order of the screen. */
export interface Problems {
  readonly hard: readonly HardProblem[];
  readonly soft: readonly SoftProblem[];
}

/** Whether another household on this phone has the mobile number. S15 supplies it. */
export type OnThisPhone = (mobile: string) => boolean;

const MOST_IN_A_FAMILY = 15;

const hard = (code: HardCode, question: string, person: string | null): HardProblem => ({
  kind: 'hard',
  code,
  question,
  person,
  words: WORDS[code],
});

/**
 * What is wrong with the form of one answer, for when its field is left. A question that has no
 * answer yet is not wrong: that is asked on Next.
 */
export function checkField(
  question: Question,
  { answers, persons }: Given,
  today: string,
  person: string | null = null,
): HardProblem | null {
  const own = person === null ? answers : persons.find(({ id }) => id === person)?.answers;
  const { wrong } = readAnswer(question, own?.[question.code], { today, persons });
  return wrong === null ? null : hard(wrong, question.code, person);
}

function hardIn(
  asked: readonly Question[],
  answers: Answers,
  person: string | null,
  around: Around,
  isWithoutHead = false,
): HardProblem[] {
  return asked.flatMap((question) => {
    const { answer, wrong } = readAnswer(question, answers[question.code], around);
    const isMissing = question.mandatory && answer === null;
    const nobody = isWithoutHead && question.code === CORE.relation ? 'no_head' : null;
    const code = wrong ?? (isMissing ? 'mandatory_missing' : nobody);
    return code === null ? [] : [hard(code, question.code, person)];
  });
}

/** One for each name that several people have, however each of them was typed. */
function sameNames(persons: readonly Person[]): SoftProblem[] {
  const byKey = new Map<string, { readonly name: string; readonly id: string }[]>();
  for (const { id, answers } of persons) {
    const name = normaliseForSave(String(answers[CORE.name] ?? ''));
    const key = comparisonKey(name);
    if (key !== '') byKey.set(key, [...(byKey.get(key) ?? []), { name, id }]);
  }
  return [...byKey].flatMap(([key, [first, second, ...others]]) =>
    first === undefined || second === undefined
      ? []
      : [
          {
            kind: 'soft',
            code: 'same_name_twice',
            question: CORE.name,
            person: second.id,
            words: { key: WORDS.same_name_twice, values: { name: first.name } },
            about: [key, ...[first, second, ...others].map(({ id }) => id)].join(' '),
          },
        ],
  );
}

function softOfFamily(persons: readonly Person[], today: string): SoftProblem[] {
  const found = sameNames(persons);
  const head = headOf(persons);
  const age = ageOn(head?.answers[CORE.birth], today);
  if (head !== undefined && age !== null && age < ADULT) {
    found.unshift({
      kind: 'soft',
      code: 'head_under_18',
      question: CORE.birth,
      person: head.id,
      words: WORDS.head_under_18,
      about: `${head.id} ${age}`,
    });
  }
  const tooMany = persons[MOST_IN_A_FAMILY];
  if (tooMany !== undefined) {
    found.unshift({
      kind: 'soft',
      code: 'family_over_15',
      question: CORE.name,
      person: tooMany.id,
      words: WORDS.family_over_15,
      about: String(persons.length),
    });
  }
  return found;
}

function softOfMobile(
  asked: readonly Question[],
  answers: Answers,
  around: Around,
  isOnThisPhone: OnThisPhone | undefined,
): SoftProblem[] {
  const question = asked.find(({ code }) => code === CORE.mobile);
  if (question === undefined || isOnThisPhone === undefined) return [];
  const { answer, wrong } = readAnswer(question, answers[CORE.mobile], around);
  if (wrong !== null || typeof answer !== 'string' || !isOnThisPhone(answer)) return [];
  return [
    {
      kind: 'soft',
      code: 'mobile_on_phone',
      question: CORE.mobile,
      person: null,
      words: WORDS.mobile_on_phone,
      about: answer,
    },
  ];
}

function problemsIn(
  step: Step,
  view: View,
  { answers, persons }: Given,
  today: string,
  isOnThisPhone: OnThisPhone | undefined,
): Problems {
  const around = { today, persons };
  const asked = view.steps.find((one) => one.step === step)?.questions ?? [];
  const own = hardIn(asked, answers, null, around);
  if (step !== 'members') {
    return { hard: own, soft: softOfMobile(asked, answers, around, isOnThisPhone) };
  }
  const isWithoutHead = headOf(persons) === undefined;
  const ofPeople = persons.flatMap((person, at) =>
    hardIn(
      view.members[at]?.questions ?? [],
      person.answers,
      person.id,
      around,
      isWithoutHead && at === 0,
    ),
  );
  const nobody = persons.length === 0 ? [hard('no_head', CORE.relation, null)] : [];
  return { hard: [...nobody, ...ofPeople, ...own], soft: softOfFamily(persons, today) };
}

/** Everything that is wrong with one step, for Next. */
export const checkStep = (
  definition: FormDefinition,
  given: Given,
  today: string,
  step: Step,
  isOnThisPhone?: OnThisPhone,
): Problems => problemsIn(step, buildView(definition, given, today), given, today, isOnThisPhone);

/** Everything that is wrong with the form, for Save. */
export function checkAll(
  definition: FormDefinition,
  given: Given,
  today: string,
  isOnThisPhone?: OnThisPhone,
): Problems {
  const view = buildView(definition, given, today);
  const found = STEPS.map((step) => problemsIn(step, view, given, today, isOnThisPhone));
  return { hard: found.flatMap((one) => one.hard), soft: found.flatMap((one) => one.soft) };
}

/** The soft problems that the member has not passed yet, or whose answers changed since. */
export const notPassed = (
  soft: readonly SoftProblem[],
  passed: readonly SoftProblem[],
): readonly SoftProblem[] =>
  soft.filter(({ code, about }) => !passed.some((one) => one.code === code && one.about === about));
