import type { Answer, Answers } from '@/services/record-store/types';

import { ageOn } from './age';
import { holds } from './conditions';
import { CORE, STEPS, type FormDefinition, type Given, type Question, type Step } from './types';

export interface StepView {
  readonly step: Step;
  /** The questions of the household in this step, as they stand on the screen. */
  readonly questions: readonly Question[];
}
export interface MemberView {
  readonly id: string;
  readonly questions: readonly Question[];
}
export interface View {
  /** All five, in order. */
  readonly steps: readonly StepView[];
  /** The people, in the order of the draft. They stand in the members step, before its questions. */
  readonly members: readonly MemberView[];
}

/** Mandatory questions first and the others last, each in the order of the form (PA-39). */
const mandatoryFirst = (questions: readonly Question[]): readonly Question[] => [
  ...questions.filter(({ mandatory }) => mandatory),
  ...questions.filter(({ mandatory }) => !mandatory),
];

const ofStep = ({ questions }: FormDefinition, wanted: Step): readonly Question[] =>
  mandatoryFirst(
    questions.filter(({ scope, step = 'household' }) => scope === 'household' && step === wanted),
  );
const ofMembers = ({ questions }: FormDefinition): readonly Question[] =>
  mandatoryFirst(questions.filter(({ scope }) => scope === 'member'));

/** Every question once, in the order in which the screens ask them. */
export const inScreenOrder = (definition: FormDefinition): readonly Question[] =>
  STEPS.flatMap((step) => [
    ...(step === 'members' ? ofMembers(definition) : []),
    ...ofStep(definition, step),
  ]);

/**
 * Those of the questions that are asked. `before` holds the answers of the questions that were
 * asked earlier, and gets those of these. So a question that is itself hidden has no answer here,
 * although the draft still keeps the one it was given.
 */
function asked(
  questions: readonly Question[],
  answers: Answers,
  before: Map<string, Answer | undefined>,
  age: number | null,
): Question[] {
  const found: Question[] = [];
  for (const question of questions) {
    const { code, condition, ask_age: ages } = question;
    if (condition !== undefined && !holds(condition, before.get(condition.question))) continue;
    if (ages !== undefined && !(age !== null && isWithin(ages, age))) continue;
    before.set(code, answers[code]);
    found.push(question);
  }
  return found;
}

const isWithin = ({ min = 0, max = Infinity }: NonNullable<Question['ask_age']>, age: number) =>
  min <= age && age <= max;

/** What is asked, by the answers so far. It keeps nothing: the same input gives the same view. */
export function buildView(definition: FormDefinition, given: Given, today: string): View {
  const household = new Map<string, Answer | undefined>();
  const steps = STEPS.map((step) => ({
    step,
    questions: asked(ofStep(definition, step), given.answers, household, null),
  }));
  const questions = ofMembers(definition);
  const members = given.persons.map(({ id, answers }) => ({
    id,
    questions: asked(questions, answers, new Map(household), ageOn(answers[CORE.birth], today)),
  }));
  return { steps, members };
}

/** The questions of one step for one person, or for the household where `person` is null. */
export const askedOf = (view: View, step: Step, person: string | null): readonly Question[] =>
  (person === null
    ? view.steps.find((one) => one.step === step)
    : view.members.find(({ id }) => id === person)
  )?.questions ?? [];
