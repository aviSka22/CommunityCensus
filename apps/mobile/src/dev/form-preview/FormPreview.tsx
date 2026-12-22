import { useEffect, useState } from 'react';

import { SecondaryButton, TextButton } from '@/design-system/components/actions/buttons';
import { MemberCard } from '@/design-system/components/records/MemberCard';
import { TopBar } from '@/design-system/components/structure/TopBar';
import { FormStep, type PeopleOnPage } from '@/design-system/form/FormStep';
import { useLanguage, type TextKey, type Words } from '@/i18n';
import {
  ageOn,
  CORE,
  dayInIndia,
  optionsOf,
  presets,
  STEPS,
  type FormDefinition,
  type Given,
  type SoftProblem,
  type Step,
} from '@/services/form-engine';
import { answered, person } from '@/services/form-engine/testing';
import { useOffline } from '@/services/network-state';
import type { Answer } from '@/services/record-store/types';

import { EnginePanel } from './EnginePanel';
import { stepTiming } from './step-timing';

const TITLE: Readonly<Record<Step, TextKey>> = {
  consent: 'consent.title',
  place: 'place.title',
  household: 'household.title',
  members: 'gallery.page_people',
  review: 'review.title',
};

/** The steps in which this form asks something. */
const stepsOf = ({ questions }: FormDefinition): readonly Step[] =>
  STEPS.filter((wanted) =>
    questions.some(
      ({ scope, step = 'household' }) => (scope === 'member' ? 'members' : step) === wanted,
    ),
  );

export interface FormPreviewProps {
  /** Shown above the form as it is. */
  readonly name: string;
  readonly definition: FormDefinition;
  /** What the form holds at the beginning. */
  readonly family: Given;
  readonly startAt?: Step;
  readonly onLeave: () => void;
}

/** A form, filled in step by step as a member would. Test builds only: nothing is saved. */
export function FormPreview({ name, definition, family, startAt, onLeave }: FormPreviewProps) {
  const language = useLanguage();
  const offline = useOffline();
  const [today] = useState(() => dayInIndia(new Date()));
  const steps = stepsOf(definition);
  const [at, setAt] = useState(() => Math.max(0, steps.indexOf(startAt ?? 'consent')));
  const [given, setGiven] = useState(family);
  const [passed, setPassed] = useState<readonly SoftProblem[]>([]);
  const [openCard, setOpenCard] = useState<string | null>(family.persons[0]?.id ?? null);
  const [isPanelOpen, setPanelOpen] = useState(false);

  const step = steps[at] ?? 'household';
  useEffect(() => {
    const frame = requestAnimationFrame(() => stepTiming.drawn());
    return () => cancelAnimationFrame(frame);
  }, [at]);
  function goTo(next: number) {
    stepTiming.begin('step');
    setAt(next);
  }

  /** The presets are written with the answer that they follow from (PA-39). */
  function answer(code: string, id: string | null, value: Answer) {
    setGiven((before) => {
      const after = answered(before, id, code, value);
      const member = after.persons.find((one) => one.id === id)?.answers ?? {};
      const { gender, respondent } = presets(member, after.persons, today);
      const withGender =
        code === CORE.relation && gender !== undefined
          ? answered(after, id, CORE.gender, gender)
          : after;
      const isOpen = (withGender.answers[CORE.respondent] ?? null) === null;
      return isOpen && respondent !== undefined
        ? answered(withGender, null, CORE.respondent, respondent)
        : withGender;
    });
  }

  function addPerson() {
    const id = `p${given.persons.length + 1}`;
    setGiven({ ...given, persons: [...given.persons, person(id, { [CORE.livesWhere]: 'here' })] });
    setOpenCard(id);
  }

  const summaryOf = (id: string): Words[] => {
    const number = given.persons.findIndex((one) => one.id === id);
    const answers = given.persons[number]?.answers ?? {};
    const typed = answers[CORE.name];
    const relation = definition.questions
      .filter(({ code }) => code === CORE.relation)
      .flatMap((question) => optionsOf(definition, question))
      .find(({ code }) => code === answers[CORE.relation]);
    const age = ageOn(answers[CORE.birth], today);
    return [
      typeof typed === 'string' && typed !== ''
        ? { text: typed }
        : { key: 'form.person', values: { number: String(number + 1) } },
      ...(relation === undefined ? [] : [{ text: relation[language] }]),
      ...(age === null ? [] : [{ key: 'gallery.age' as const, values: { age: String(age) } }]),
    ];
  };

  const cards = ({ members, field, problems }: PeopleOnPage) => (
    <>
      {members.map(({ id, questions }, number) => (
        <MemberCard
          key={id}
          summary={summaryOf(id)}
          open={id === openCard}
          complete={!problems.some((problem) => problem.person === id)}
          onToggle={() => setOpenCard(id === openCard ? null : id)}
          testID={`person-${number + 1}`}
        >
          {questions.map((question) => field(question, id))}
        </MemberCard>
      ))}
      <SecondaryButton
        words="gallery.add_person"
        icon="add"
        onPress={addPerson}
        testID="add-person"
      />
    </>
  );

  return (
    <>
      <FormStep
        page={step}
        title={TITLE[step]}
        state="ready"
        offline={offline}
        top={
          <TopBar
            title={{ text: name }}
            onBack={at === 0 ? onLeave : () => goTo(at - 1)}
            trailing={
              <TextButton
                words="gallery.form_panel"
                onPress={() => setPanelOpen(true)}
                testID="open-panel"
              />
            }
          />
        }
        step={step}
        definition={definition}
        given={given}
        today={today}
        onAnswer={(question, id, value) => answer(question.code, id, value)}
        passed={passed}
        onNext={(passedNow) => {
          setPassed([...passed, ...passedNow]);
          if (at + 1 < steps.length) goTo(at + 1);
          else setPanelOpen(true);
        }}
        onShow={setOpenCard}
      >
        {step === 'members' ? cards : undefined}
      </FormStep>
      <EnginePanel
        open={isPanelOpen}
        definition={definition}
        given={given}
        today={today}
        onClose={() => setPanelOpen(false)}
      />
    </>
  );
}
