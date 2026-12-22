import { ChoiceRows } from '@/design-system/components/choices/ChoiceRow';
import { NumberField } from '@/design-system/components/entry/NumberField';
import { TextField } from '@/design-system/components/entry/TextField';
import { InSight } from '@/design-system/components/structure/InSight';
import { optionWords, type Question } from '@/services/collection';

import { problemWords, type StepProps } from './StepPage';

const TYPED: readonly Question['type'][] = ['name', 'short_text', 'mobile'];

/** One question, drawn by its type. */
export function QuestionField({ question, form, flow }: StepProps & { question: Question }) {
  const { code, label, required, type, options } = question;
  const { look } = form;
  const answer = form.answers[code];
  const value = typeof answer === 'string' ? answer : null;
  const isTyped = TYPED.includes(type);
  const around = {
    label,
    required,
    error: problemWords(form.problems[code], isTyped),
    testID: `field-${code}`,
  };
  const field = {
    ...around,
    value: value ?? '',
    onChange: (typed: string) => flow.type(code, typed),
    onLeave: () => flow.leaveField(code),
  };
  return (
    <InSight look={look?.at === code ? look : null}>
      {type === 'mobile' ? (
        <NumberField {...field} />
      ) : isTyped ? (
        <TextField {...field} kind="name" />
      ) : (
        <ChoiceRows
          {...around}
          options={options.map((id) => ({ id, words: optionWords(question, id) }))}
          value={value}
          onChange={(option) => flow.choose(code, option)}
        />
      )}
    </InSight>
  );
}
