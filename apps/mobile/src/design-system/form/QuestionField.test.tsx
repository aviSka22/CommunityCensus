import { act, fireEvent, screen, userEvent, within } from '@testing-library/react-native';
import { useState } from 'react';

import { renderIn } from '@/dev/render';
import type { FormDefinition } from '@/services/form-engine';
import { ALL_TYPES, question, VERSION_1 } from '@/services/form-engine/testing';
import type { Answer } from '@/services/record-store/types';

import { withLineEnds } from '../base/line-ends';
import { SECOND_TAP_MS } from '../base/second-tap';
import { NEXT_BOX_MS } from '../components/entry/DateField';

import { QuestionField, type QuestionFieldProps } from './QuestionField';

const nothing = () => undefined;

/** Time goes on between two taps, also from one test to the next. */
let now = 0;
beforeEach(() => {
  jest.spyOn(performance, 'now').mockImplementation(() => (now += SECOND_TAP_MS));
});
afterEach(() => jest.restoreAllMocks());

/** Draws one question in English and keeps its answer, as the draft would. */
async function draw(
  definition: FormDefinition,
  code: string,
  { answer: first, ...props }: Partial<QuestionFieldProps> = {},
) {
  const answers: { readonly how: 'tap' | 'typed'; readonly answer: Answer }[] = [];
  function Kept() {
    const [answer, setAnswer] = useState(first);
    const keep = (how: 'tap' | 'typed') => (given: Answer) => {
      answers.push({ how, answer: given });
      setAnswer(given);
    };
    return (
      <QuestionField
        definition={definition}
        question={question(definition, code)}
        answer={answer}
        onChoose={keep('tap')}
        onType={keep('typed')}
        onLeave={nothing}
        {...props}
      />
    );
  }
  await renderIn({ language: 'en' }, <Kept />);
  return answers;
}
const radios = () => screen.getAllByRole('radio').map((row) => row.props['accessibilityLabel']);
const label = (code: string, definition = ALL_TYPES) => question(definition, code).label.en;

describe('the label', () => {
  it.each(ALL_TYPES.questions.map((one) => [one.code, one.type, one.mandatory] as const))(
    'of %s (%s) stands above, and "required" is said in words: %s',
    async (code, _, isRequired) => {
      await draw(ALL_TYPES, code);
      expect(screen.getAllByText(withLineEnds(label(code)))[0]).toBeOnTheScreen();
      expect(screen.queryAllByText('required')).toHaveLength(isRequired ? 1 : 0);
    },
  );

  it('is in the language of the member, like the options', async () => {
    const { label: words, options = [] } = question(ALL_TYPES, 'q002');
    await renderIn(
      { language: 'kn' },
      <QuestionField
        definition={ALL_TYPES}
        question={question(ALL_TYPES, 'q002')}
        answer={null}
        onChoose={nothing}
        onType={nothing}
        onLeave={nothing}
      />,
    );
    expect(screen.getByText(words.kn)).toBeOnTheScreen();
    expect(screen.getByRole('checkbox', { name: options[0]?.kn })).toBeOnTheScreen();
  });
});

describe('choices', () => {
  it('up to seven stand as rows, and nothing is chosen in advance', async () => {
    const answers = await draw(VERSION_1, 'ration_card');
    expect(screen.getAllByRole('radio')).toHaveLength(5);
    for (const row of screen.getAllByRole('radio')) expect(row).not.toBeChecked();
    await userEvent.press(screen.getByTestId('choice-bpl'));
    expect(answers).toEqual([{ how: 'tap', answer: 'bpl' }]);
    expect(screen.getByTestId('choice-bpl')).toBeChecked();
  });

  it('seven are the most that do', async () => {
    const { options = [], ...rest } = question(ALL_TYPES, 'q001');
    const withOptions = (count: number) => ({
      ...ALL_TYPES,
      questions: [{ ...rest, options: options.slice(0, count) }],
    });
    await draw(withOptions(7), 'q001');
    expect(screen.getAllByRole('radio')).toHaveLength(7);
    await draw(withOptions(8), 'q001');
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
  });

  it('a preset shows as chosen, and changes with one tap', async () => {
    const answers = await draw(VERSION_1, 'lives_where', { answer: 'here' });
    expect(screen.getByTestId('choice-here')).toBeChecked();
    await userEvent.press(screen.getByTestId('choice-outside_karnataka'));
    expect(answers).toEqual([{ how: 'tap', answer: 'outside_karnataka' }]);
    expect(screen.getByTestId('choice-here')).not.toBeChecked();
  });

  it('nine open over the screen, and are found in either language', async () => {
    const answers = await draw(ALL_TYPES, 'q001');
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    await userEvent.press(screen.getByTestId('field-q001'));
    expect(radios()).toHaveLength(9);
    await fireEvent.changeText(screen.getByTestId('picker-search'), 'TAP');
    expect(radios()).toEqual(['Tap in the house', 'Tap in the street']);
    await fireEvent.changeText(screen.getByTestId('picker-search'), 'ನದಿ');
    expect(radios()).toEqual(['River']);
    await userEvent.press(screen.getByTestId('choice-river'));
    expect(answers).toEqual([{ how: 'tap', answer: 'river' }]);
    expect(within(screen.getByTestId('field-q001')).getByText('River')).toBeOnTheScreen();
  });

  it('several answers have a tick each', async () => {
    const answers = await draw(ALL_TYPES, 'q002');
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    await userEvent.press(screen.getByTestId('choice-motorcycle'));
    await userEvent.press(screen.getByTestId('choice-bicycle'));
    await userEvent.press(screen.getByTestId('choice-motorcycle'));
    expect(answers.map(({ answer }) => answer)).toEqual([
      ...[['motorcycle'], ['motorcycle', 'bicycle'], ['bicycle']],
    ]);
  });

  it('sub-communities are always rows, the one used last first', async () => {
    await draw(ALL_TYPES, 'sub_community', { lastSubCommunity: 'sc04' });
    expect(radios()).toEqual([
      ...['04', '01', '02', '05', '06', '07', '08'].map((number) => `Sub-community ${number}`),
      'Other',
    ]);
    // More than seven, and still no search.
    expect(radios()).toHaveLength(8);
  });

  it('in the card of a person the relation opens a sheet, and the gender is short', async () => {
    const answers = await draw(VERSION_1, 'relation');
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    await userEvent.press(screen.getByTestId('field-relation'));
    expect(screen.queryByTestId('picker-search')).toBeNull();
    expect(screen.getAllByRole('radio')).toHaveLength(14);
    await userEvent.press(screen.getByTestId('choice-daughter'));
    expect(answers).toEqual([{ how: 'tap', answer: 'daughter' }]);
    // The sheet is closed, and the field says what was chosen, to a screen reader too.
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    const field = screen.getByTestId('field-relation');
    expect(within(field).getByText('Daughter')).toBeOnTheScreen();
    expect(field).toHaveAccessibleName(`${label('relation', VERSION_1)}, Daughter`);
    await userEvent.press(field);
    expect(screen.getByRole('radio', { checked: true })).toHaveAccessibleName('Daughter');

    await draw(VERSION_1, 'gender', { answer: 'male' });
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    // Only a chip shows its choice with a tick of its own.
    const chip = within(screen.getByTestId('choice-male'));
    expect(chip.getByTestId('icon-done', { includeHiddenElements: true })).toBeTruthy();
  });

  const called = (names: readonly string[]) =>
    names.map((name, at) => ({ id: `p${at}`, words: { text: name }, names: [name] }));

  it('those who can answer for the family are its people', async () => {
    const answers = await draw(ALL_TYPES, 'respondent', { people: called(['Uma', 'Raju']) });
    expect(radios()).toEqual(['Uma', 'Raju']);
    await userEvent.press(screen.getByTestId('choice-p1'));
    expect(answers).toEqual([{ how: 'tap', answer: 'p1' }]);
  });

  it('all of a large family can be chosen, to the last', async () => {
    const people = called(Array.from({ length: 16 }, (_, at) => `Sample ${at + 1}`));
    const answers = await draw(ALL_TYPES, 'respondent', { people });
    await userEvent.press(screen.getByTestId('field-respondent'));
    await userEvent.type(screen.getByTestId('picker-search'), 'Sample 16');
    await userEvent.press(screen.getByTestId('choice-p15'));
    expect(answers).toEqual([{ how: 'tap', answer: 'p15' }]);
  });
});

describe('a retired option', () => {
  it('is not offered', async () => {
    await draw(ALL_TYPES, 'q002');
    expect(screen.queryByText('Bullock cart')).toBeNull();
  });

  it('still shows its label where an answer holds it, until that answer changes', async () => {
    await draw(ALL_TYPES, 'q002', { answer: ['bullock_cart'] });
    expect(screen.getByRole('checkbox', { name: 'Bullock cart' })).toBeChecked();
    await userEvent.press(screen.getByTestId('choice-bullock_cart'));
    expect(screen.queryByText('Bullock cart')).toBeNull();

    await draw(ALL_TYPES, 'sub_community', { answer: 'sc03' });
    expect(screen.getByRole('radio', { name: 'Sub-community 03' })).toBeChecked();
    await userEvent.press(screen.getByTestId('choice-sc01'));
    expect(screen.queryByRole('radio', { name: 'Sub-community 03' })).toBeNull();
  });
});

it('an option that is left out is not offered, and still shows where an answer holds it', async () => {
  const props = { leftOut: ['bpl', 'none'] };
  await draw(VERSION_1, 'ration_card', { ...props, answer: 'none' });
  const offered = (question(VERSION_1, 'ration_card').options ?? [])
    .filter(({ code }) => code !== 'bpl')
    .map(({ en }) => en);
  expect(radios()).toEqual(offered);
  expect(screen.getByRole('radio', { checked: true })).toHaveAccessibleName('No card');
});

describe('what is typed', () => {
  it.each([
    ['q003', 'number-pad'],
    ['mobile', 'number-pad'],
    ['q004', 'default'],
    ['head_name', 'default'],
  ])('%s opens the keyboard %s, and no keyboard corrects it', async (code, keyboard) => {
    await draw(ALL_TYPES, code);
    const { props } = screen.getByTestId(`field-${code}`);
    expect(props).toMatchObject({ keyboardType: keyboard, autoCorrect: false });
  });

  it('stays as it is typed while the field is open, in any script', async () => {
    const answers = await draw(ALL_TYPES, 'head_name');
    // A keyboard can give a vowel sign in two parts, which one text holds until it is saved.
    const typed = '  ಕೆ.  ರಾಜು Kumar ೧ ಕ\u0CC6\u0CD5';
    await fireEvent.changeText(screen.getByTestId('field-head_name'), typed);
    expect(answers).toEqual([{ how: 'typed', answer: typed }]);
    expect(screen.getByTestId('field-head_name').props['value']).toBe(typed);
  });

  it('a number is held in digits of one script', async () => {
    const answers = await draw(ALL_TYPES, 'mobile');
    await fireEvent.changeText(screen.getByTestId('field-mobile'), '೦೧೨೩೪೫೬೭೮೯');
    expect(answers).toEqual([{ how: 'typed', answer: '0123456789' }]);
  });

  it('a whole number has no more digits than are held exactly', async () => {
    await draw(ALL_TYPES, 'q003');
    const { maxLength } = screen.getByTestId('field-q003').props as { maxLength: number };
    const most = Number('9'.repeat(maxLength));
    expect(Number.isSafeInteger(most)).toBe(true);
    expect(Number.isSafeInteger(most * 10)).toBe(false);
  });

  it('a date has three boxes, and one of them alone is kept too', async () => {
    const answers = await draw(ALL_TYPES, 'q005');
    await fireEvent.changeText(screen.getByTestId('year'), '1990');
    await fireEvent.changeText(screen.getByTestId('day'), '5');
    await fireEvent.changeText(screen.getByTestId('month'), '3');
    expect(answers.map(({ answer }) => answer)).toEqual(['1990--', '1990--5', '1990-3-5']);
    for (const part of ['year', 'month', 'day']) {
      await fireEvent.changeText(screen.getByTestId(part), '');
    }
    expect(answers.at(-1)).toEqual({ how: 'typed', answer: null });
  });

  it('the age is asked first, then the date, and the draft keeps both', async () => {
    const answers = await draw(VERSION_1, 'birth');
    const boxes = screen.getAllByTestId(/^(age|day|month|year)$/);
    expect(boxes.map(({ props }) => props['testID'] as string)).toEqual([
      ...['age', 'day', 'month', 'year'],
    ]);
    await fireEvent.changeText(screen.getByTestId('age'), '೪೦');
    await fireEvent.changeText(screen.getByTestId('year'), '1986');
    await fireEvent.changeText(screen.getByTestId('age'), '');
    expect(answers.map(({ answer }) => answer)).toEqual([
      { age: 40 },
      { age: 40, birth_date: '1986--' },
      { birth_date: '1986--' },
    ]);
  });

  it('the way from one box of a date to the next is not leaving it', async () => {
    jest.useFakeTimers();
    const left = jest.fn();
    await draw(VERSION_1, 'birth', { onLeave: left });
    await fireEvent(screen.getByTestId('day'), 'blur');
    await fireEvent(screen.getByTestId('month'), 'focus');
    await act(() => jest.advanceTimersByTime(NEXT_BOX_MS * 2));
    expect(left).not.toHaveBeenCalled();
    await fireEvent(screen.getByTestId('month'), 'blur');
    await act(() => jest.advanceTimersByTime(NEXT_BOX_MS * 2));
    expect(left).toHaveBeenCalledTimes(1);
    await fireEvent(screen.getByTestId('age'), 'blur');
    expect(left).toHaveBeenCalledTimes(2);
    // Nor is a date left on a page that is gone: what is wrong with it would be said on the next.
    await fireEvent(screen.getByTestId('year'), 'blur');
    await screen.unmount();
    await act(() => jest.advanceTimersByTime(NEXT_BOX_MS * 2));
    expect(left).toHaveBeenCalledTimes(2);
    jest.useRealTimers();
  });
});
