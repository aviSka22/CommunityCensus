import { useState, type ReactNode } from 'react';
import { AccessibilityInfo } from 'react-native';

import { useLanguage, useSay, useSpoken, type Words } from '@/i18n';
import {
  buildView,
  checkField,
  checkStep,
  CORE,
  notPassed,
  readAnswer,
  STEPS,
  type FormDefinition,
  type Given,
  type HardProblem,
  type MemberView,
  type OnThisPhone,
  type Question,
  type SoftProblem,
  type Step,
} from '@/services/form-engine';
import type { Answer } from '@/services/record-store/types';

import { MainButton } from '../components/actions/buttons';
import { InSight } from '../components/structure/InSight';
import { Questions } from '../components/structure/Questions';
import { StepHeader } from '../components/structure/StepHeader';
import { ScreenStates, type ScreenStatesProps } from '../states/ScreenStates';

import { QuestionField, type Choice } from './QuestionField';
import { SoftCheckSheet } from './SoftCheckSheet';

/** The people whom a page asks about. */
export interface PeopleOnPage {
  /** With the questions that are asked of each. */
  readonly members: readonly MemberView[];
  /** Draws one question of a person. */
  readonly field: (question: Question, person: string) => ReactNode;
  /** What is still open or wrong, also where the member has not been told of it yet. */
  readonly problems: readonly HardProblem[];
}

export interface FormStepProps extends Pick<
  ScreenStatesProps,
  'state' | 'error' | 'offline' | 'top'
> {
  /** Names the page. Another name is another page: it begins at its top, with no problem shown. */
  readonly page: string;
  readonly title: Words;
  readonly onHelp?: () => void;
  readonly step: Step;
  /** Which questions of the step stand on this page; all of them where it is left out. */
  readonly asks?: (question: Question) => boolean;
  readonly definition: FormDefinition;
  readonly given: Given;
  /** The day in India, on the phone's clock. */
  readonly today: string;
  readonly isOnThisPhone?: OnThisPhone;
  /** Who can be the answer where the form asks who; all of the family where it is left out. */
  readonly people?: readonly Choice[];
  readonly lastSubCommunity?: string | null;
  /** The draft takes every change at once. `person` is null for a question of the household. */
  readonly onAnswer: (question: Question, person: string | null, answer: Answer) => void;
  readonly onLeave?: (question: Question, person: string | null) => void;
  /** The soft problems that the member has passed in this form so far. */
  readonly passed: readonly SoftProblem[];
  /** Nothing holds the member here any more. `passed` are those that were passed just now. */
  readonly onNext: (passed: readonly SoftProblem[]) => void;
  readonly nextWords?: Words;
  /** Draws the cards of the people, where the page asks about them. */
  readonly children?: (people: PeopleOnPage) => ReactNode;
  /** A question of this person has to come into sight, so the card has to be open. */
  readonly onShow?: (person: string) => void;
}

const keyOf = (question: string, person: string | null): string => `${person ?? ''} ${question}`;
const always = () => true;

/** One page of a form: its questions in one scroll, what is wrong with them, and Next. */
export const FormStep = (props: FormStepProps) => <Page key={props.page} {...props} />;

function Page({
  page,
  title,
  onHelp,
  step,
  asks = always,
  definition,
  given,
  today,
  isOnThisPhone,
  people,
  lastSubCommunity,
  onAnswer,
  onLeave,
  passed,
  onNext,
  nextWords = 'common.next',
  children,
  onShow,
  ...screen
}: FormStepProps) {
  const language = useLanguage();
  const say = useSay();
  const spoken = useSpoken();
  /** The questions whose problem the member was told of. */
  const [told, setTold] = useState<ReadonlySet<string>>(new Set());
  const [look, setLook] = useState<{ readonly at: string } | null>(null);
  const [justChosen, setJustChosen] = useState<readonly [Question, string | null] | null>(null);
  const [asking, setAsking] = useState<readonly SoftProblem[]>([]);

  const view = buildView(definition, given, today);
  const questions = (view.steps.find((one) => one.step === step)?.questions ?? []).filter(asks);
  const members =
    step === 'members'
      ? view.members.map((one) => ({ ...one, questions: one.questions.filter(asks) }))
      : [];
  const problems = checkStep(definition, given, today, step, isOnThisPhone);
  const isHere = ({ question }: HardProblem | SoftProblem) =>
    definition.questions.some((one) => one.code === question && asks(one));
  const hard = problems.hard.filter(isHere);

  const answerOf = ({ code }: Question, person: string | null) =>
    (person === null ? given.answers : given.persons.find(({ id }) => id === person)?.answers)?.[
      code
    ];
  const isOpen = (question: Question, person: string | null) =>
    readAnswer(question, answerOf(question, person), { today, persons: given.persons }).answer ===
    null;

  // Only once the answer is in the draft is it known what it asks next.
  if (justChosen !== null && !isOpen(...justChosen)) {
    const [{ code }, person] = justChosen;
    const asked =
      person === null ? questions : (members.find(({ id }) => id === person)?.questions ?? []);
    const next = asked
      .slice(asked.findIndex((one) => one.code === code) + 1)
      .find((one) => isOpen(one, person));
    setJustChosen(null);
    if (next !== undefined) setLook({ at: keyOf(next.code, person) });
  }

  function speak({ question, words }: HardProblem) {
    const label = definition.questions.find(({ code }) => code === question)?.label[language];
    AccessibilityInfo.announceForAccessibility(say(spoken({ text: label ?? '' }, words)));
  }

  function change(question: Question, person: string | null, answer: Answer) {
    const key = keyOf(question.code, person);
    setTold((before) => new Set([...before].filter((one) => one !== key)));
    setLook(null);
    onAnswer(question, person, answer);
  }

  function choose(question: Question, person: string | null, answer: Answer) {
    if (isOpen(question, person)) setJustChosen([question, person]);
    change(question, person, answer);
  }

  function leave(question: Question, person: string | null) {
    onLeave?.(question, person);
    const problem = checkField(question, given, today, person);
    if (problem === null) return;
    setTold((before) => new Set([...before, keyOf(question.code, person)]));
    speak(problem);
  }

  function next() {
    const [first] = hard;
    if (first !== undefined) {
      setTold(new Set(hard.map(({ question, person }) => keyOf(question, person))));
      setLook({ at: keyOf(first.question, first.person) });
      if (first.person !== null) onShow?.(first.person);
      return speak(first);
    }
    const toAsk = notPassed(problems.soft.filter(isHere), passed);
    if (toAsk.length === 0) onNext([]);
    else setAsking(toAsk);
  }

  const everyone = given.persons.map(({ id, answers }, at): Choice => {
    const name = answers[CORE.name];
    return typeof name === 'string' && name.trim() !== ''
      ? { id, words: { text: name }, names: [name] }
      : { id, words: { key: 'form.person', values: { number: String(at + 1) } }, names: [] };
  });

  const field = (question: Question, person: string | null) => {
    const key = keyOf(question.code, person);
    const problem = hard.find((one) => keyOf(one.question, one.person) === key);
    return (
      <InSight key={key} look={look?.at === key ? look : null}>
        <QuestionField
          definition={definition}
          question={question}
          answer={answerOf(question, person)}
          problem={told.has(key) ? problem?.words : undefined}
          onChoose={(answer) => choose(question, person, answer)}
          onType={(answer) => change(question, person, answer)}
          onLeave={() => leave(question, person)}
          people={people ?? everyone}
          lastSubCommunity={lastSubCommunity}
        />
      </InSight>
    );
  };

  return (
    <ScreenStates
      {...screen}
      action={
        screen.state === 'error' ? undefined : (
          <MainButton words={nextWords} onPress={next} testID="next" />
        )
      }
      testID={`step-${page}`}
    >
      <StepHeader step={STEPS.indexOf(step) + 1} of={STEPS.length} title={title} onHelp={onHelp} />
      {children?.({ members, field, problems: hard.filter(({ person }) => person !== null) })}
      <Questions>{questions.map((question) => field(question, null))}</Questions>
      <SoftCheckSheet
        problems={asking}
        onPass={() => {
          setAsking([]);
          onNext(asking);
        }}
        onClose={() => setAsking([])}
      />
    </ScreenStates>
  );
}
