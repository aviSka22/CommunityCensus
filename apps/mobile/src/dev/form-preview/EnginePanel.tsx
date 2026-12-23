import { AppText } from '@/design-system/base/AppText';
import { BottomSheet } from '@/design-system/components/structure/BottomSheet';
import {
  buildView,
  checkAll,
  finalAnswers,
  type FormDefinition,
  type Given,
} from '@/services/form-engine';

const listed = (codes: readonly string[]) => codes.join(', ') || '-';

/** What the engine makes of the form so far, in its own codes: the same in both languages. */
export function linesOf(definition: FormDefinition, given: Given, today: string): string[] {
  const numberOf = (person: string | null) =>
    person === null ? '' : ` ${given.persons.findIndex(({ id }) => id === person) + 1}`;
  const view = buildView(definition, given, today);
  const { hard, soft } = checkAll(definition, given, today);
  const { answers, persons, flags } = finalAnswers(definition, given, today, soft);
  return [
    ...view.steps.map(
      ({ step, questions }) => `${step}: ${listed(questions.map(({ code }) => code))}`,
    ),
    ...view.members.map(
      ({ id, questions }) => `person${numberOf(id)}: ${listed(questions.map(({ code }) => code))}`,
    ),
    `hard: ${listed(hard.map(({ code, question, person }) => `${code} ${question}${numberOf(person)}`))}`,
    `soft: ${listed(soft.map(({ code }) => code))}`,
    `answers: ${JSON.stringify(answers)}`,
    ...Object.entries(persons).map(
      ([id, answered]) => `answers${numberOf(id)}: ${JSON.stringify(answered)}`,
    ),
    `flags: ${listed(flags)}`,
  ];
}

export interface EnginePanelProps {
  readonly open: boolean;
  readonly definition: FormDefinition;
  readonly given: Given;
  readonly today: string;
  readonly onClose: () => void;
}

/** The view, the problems and the final answers. On the screen only: nothing of it is kept. */
export function EnginePanel({ open, definition, given, today, onClose }: EnginePanelProps) {
  return (
    <BottomSheet open={open} title="gallery.form_panel" onClose={onClose} testID="engine-panel">
      {open
        ? linesOf(definition, given, today).map((line) => (
            <AppText key={line} words={{ text: line }} />
          ))
        : null}
    </BottomSheet>
  );
}
