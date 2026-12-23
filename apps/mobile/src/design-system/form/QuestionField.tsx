import { useState, type ComponentType } from 'react';

import { useLanguage, type Words } from '@/i18n';
import {
  birthOrAgeOf,
  chosenIn,
  CORE,
  optionsOf,
  type FormDefinition,
  type Question,
} from '@/services/form-engine';
import type { Answer } from '@/services/record-store/types';
import { comparisonKey } from '@/services/text/comparison-key';

import type { QuestionProps } from '../base/Question';
import { ChoiceRows, TickRows, type Option } from '../components/choices/ChoiceRow';
import { ChoiceSheet } from '../components/choices/ChoiceSheet';
import { SearchPicker } from '../components/choices/SearchPicker';
import { ShortChips } from '../components/choices/ShortChips';
import { DateField, type DateParts } from '../components/entry/DateField';
import { DateOrAgeField } from '../components/entry/DateOrAgeField';
import { NumberField } from '../components/entry/NumberField';
import { TextField } from '../components/entry/TextField';

/** One thing that can be chosen. A search finds it by any of its names, in either language. */
export interface Choice extends Option<string> {
  readonly names: readonly string[];
}

export interface QuestionFieldProps {
  readonly definition: FormDefinition;
  readonly question: Question;
  /** As the draft holds it. A preset is an ordinary answer (PA-39). */
  readonly answer: Answer | undefined;
  readonly problem?: Words;
  /** One tap, and the question is answered. */
  readonly onChoose: (answer: Answer) => void;
  /** Every other change: with each key, each tick. */
  readonly onType: (answer: Answer) => void;
  readonly onLeave: () => void;
  /** Those of the family who can be the answer, for a question that asks who. */
  readonly people?: readonly Choice[];
  /** The sub-community that stands first in its list: the one that was used last. */
  readonly lastSubCommunity?: string | null;
  /** The codes of the options that are not offered here. */
  readonly leftOut?: readonly string[];
}

interface FieldProps extends Omit<
  QuestionFieldProps,
  'definition' | 'question' | 'problem' | 'leftOut'
> {
  readonly code: string;
  readonly around: QuestionProps & { readonly testID: string };
  readonly choices: readonly Choice[];
}

const MOST_ROWS = 7;
/** A whole number of this many digits is always held exactly. */
const MOST_DIGITS = 15;

const oneOf = (answer: Answer | undefined): string | null => chosenIn(answer)[0] ?? null;
/** What was typed, as it was typed. The engine makes the answer of it at Save. */
const typedIn = (answer: Answer | undefined): string =>
  typeof answer === 'string' || typeof answer === 'number' ? String(answer) : '';

const Rows = ({ around, choices, answer, onChoose }: FieldProps) => (
  <ChoiceRows {...around} options={choices} value={oneOf(answer)} onChange={onChoose} />
);
const Sheet = ({ around, choices, answer, onChoose }: FieldProps) => (
  <ChoiceSheet {...around} options={choices} value={oneOf(answer)} onChange={onChoose} />
);
const Chips = ({ around, choices, answer, onChoose }: FieldProps) => (
  <ShortChips {...around} options={choices} value={oneOf(answer)} onChange={onChoose} />
);

function LongList({ around, choices, answer, onChoose }: FieldProps) {
  const [typed, setTyped] = useState('');
  const key = comparisonKey(typed.trim());
  return (
    <SearchPicker
      {...around}
      value={choices.find(({ id }) => id === oneOf(answer)) ?? null}
      onChange={({ id }) => onChoose(id)}
      onSearch={setTyped}
      found={choices.filter(({ names }) => names.some((name) => comparisonKey(name).includes(key)))}
    />
  );
}
const List = (props: FieldProps) =>
  props.choices.length > MOST_ROWS ? <LongList {...props} /> : <Rows {...props} />;

/** In the card of a person, two questions take less room than large rows (PA-52). */
function OneChoice(props: FieldProps) {
  if (props.code === CORE.relation) return <Sheet {...props} />;
  if (props.code === CORE.gender) return <Chips {...props} />;
  return <List {...props} />;
}

const Person = ({ people = [], ...props }: FieldProps) => <List {...props} choices={people} />;

/** Always large rows, however many there are (PA-39). */
function SubCommunity({ choices, lastSubCommunity: last, ...props }: FieldProps) {
  const lastFirst = [
    ...choices.filter(({ id }) => id === last),
    ...choices.filter(({ id }) => id !== last),
  ];
  return <Rows {...props} choices={lastFirst} />;
}

const Ticks = ({ around, choices, answer, onType }: FieldProps) => (
  <TickRows {...around} options={choices} value={chosenIn(answer)} onChange={onType} />
);
const Text = ({ around, answer, onType, onLeave }: FieldProps) => (
  <TextField {...around} kind="name" value={typedIn(answer)} onChange={onType} onLeave={onLeave} />
);
const Mobile = ({ around, answer, onType, onLeave }: FieldProps) => (
  <NumberField {...around} value={typedIn(answer)} onChange={onType} onLeave={onLeave} />
);
const WholeNumber = ({ around, answer, onType, onLeave }: FieldProps) => (
  <NumberField
    {...around}
    maxLength={MOST_DIGITS}
    value={typedIn(answer)}
    onChange={onType}
    onLeave={onLeave}
  />
);

/** The draft holds a date as its boxes stand: `1990-3-` lacks its day. */
function partsOf(typed = ''): DateParts {
  const [year = '', month = '', day = ''] = typed.split('-');
  return { day, month, year };
}
const typedDate = ({ day, month, year }: DateParts): string | null =>
  `${day}${month}${year}` === '' ? null : `${year}-${month}-${day}`;

const Day = ({ around, answer, onType, onLeave }: FieldProps) => (
  <DateField
    {...around}
    value={partsOf(typedIn(answer))}
    onChange={(parts) => onType(typedDate(parts))}
    onLeave={onLeave}
  />
);

function Birth({ around, answer, onType, onLeave }: FieldProps) {
  const { birth_date: typed, age } = birthOrAgeOf(answer);
  return (
    <DateOrAgeField
      {...around}
      value={{ ...partsOf(typed), age: typedIn(age) }}
      onChange={({ age: years, ...parts }) => {
        const date = typedDate(parts);
        onType({
          ...(date === null ? {} : { birth_date: date }),
          ...(years === '' ? {} : { age: Number(years) }),
        } as Answer);
      }}
      onLeave={onLeave}
    />
  );
}

/** Beside the engine's table of answers, the only place that knows the types apart (S11). */
const BY_TYPE: Readonly<Record<Question['type'], ComponentType<FieldProps>>> = {
  single_choice: OneChoice,
  multi_choice: Ticks,
  number: WholeNumber,
  short_text: Text,
  date: Day,
  yes_no: List,
  name: Text,
  mobile: Mobile,
  birth_or_age: Birth,
  member_ref: Person,
  sub_community: SubCommunity,
};
/** One question of a form, drawn by its type, with what is wrong beside it. */
export function QuestionField({
  definition,
  question,
  problem,
  leftOut = [],
  ...props
}: QuestionFieldProps) {
  const language = useLanguage();
  const { code, type, label, mandatory } = question;
  const held = chosenIn(props.answer);
  // An answer that holds an option which is retired or left out still shows it.
  const choices = optionsOf(definition, question)
    .filter(
      ({ code: option, retired }) =>
        held.includes(option) || (retired !== true && !leftOut.includes(option)),
    )
    .map(({ code: id, kn, en }) => ({
      id,
      words: { text: language === 'kn' ? kn : en },
      names: [kn, en],
    }));
  const Field = BY_TYPE[type];
  return (
    <Field
      {...props}
      code={code}
      choices={choices}
      around={{
        label: { text: label[language] },
        required: mandatory,
        error: problem,
        errorIsSpoken: true,
        testID: `field-${code}`,
      }}
    />
  );
}
