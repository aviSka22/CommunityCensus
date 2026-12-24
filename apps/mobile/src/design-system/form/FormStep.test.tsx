import { act, fireEvent, screen, userEvent, within } from '@testing-library/react-native';
import { useState } from 'react';
import {
  AccessibilityInfo,
  DeviceEventEmitter,
  Keyboard,
  ScrollView,
  View,
  type LayoutRectangle,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';

import { pageMoved, renderIn } from '@/dev/render';
import { translate, type Language } from '@/i18n';
import {
  finalAnswers,
  type FormDefinition,
  type Given,
  type HardProblem,
  type SoftProblem,
} from '@/services/form-engine';
import {
  ALL_TYPES,
  answered,
  FAMILY,
  given as draftOf,
  person,
  question,
  TODAY,
  VERSION_1,
} from '@/services/form-engine/testing';
import type { Answer } from '@/services/record-store/types';

import { withLineEnds } from '../base/line-ends';
import { SECOND_TAP_MS } from '../base/second-tap';
import { NEXT_BOX_MS } from '../components/entry/DateField';
import { MemberCard } from '../components/records/MemberCard';
import { space } from '../tokens';

import { FormStep, type FormStepProps } from './FormStep';

/** Where the page moved to, in order. `InSight.test.tsx` tests that the page then moves. */
const mockLooks: string[] = [];
jest.mock('../components/structure/InSight', () => {
  const { createElement, useEffect } = jest.requireActual<typeof import('react')>('react');
  const actual = jest.requireActual<typeof import('../components/structure/InSight')>(
    '../components/structure/InSight',
  );
  const Recorded: typeof actual.InSight = (props) => {
    const look = props.look as { readonly key: string } | null;
    useEffect(() => {
      if (look !== null) mockLooks.push(look.key.trim());
    }, [look]);
    return createElement(actual.InSight, props);
  };
  return { ...actual, InSight: Recorded };
});

const spoken = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
/** Time goes on between two taps, also from one test to the next. */
let now = 0;
beforeEach(() => {
  mockLooks.length = 0;
  spoken.mockClear();
  jest.spyOn(performance, 'now').mockImplementation(() => (now += SECOND_TAP_MS));
});
afterEach(() => jest.restoreAllMocks());

/** What does not matter to a test. */
const PLAIN = {
  title: 'gallery.title',
  state: 'ready',
  offline: false,
  today: TODAY,
  passed: [],
  onNext: () => undefined,
} as const satisfies Partial<FormStepProps>;

interface Filled {
  readonly next: jest.Mock;
  readonly show: jest.Mock;
  readonly draft: () => Given;
  /** What the screen is told is wrong with its people, to draw their cards. */
  readonly inCards: () => readonly HardProblem[];
}

/** Draws one page and keeps its answers, as the draft would. The cards of a small family are open. */
async function draw(
  definition: FormDefinition,
  start: Given,
  step: FormStepProps['step'],
  props: Partial<FormStepProps> = {},
  language: Language = 'en',
): Promise<Filled> {
  const next = jest.fn();
  const show = jest.fn();
  let draft = start;
  let inCards: readonly HardProblem[] = [];
  function Filling() {
    const [given, setGiven] = useState(start);
    const keep: FormStepProps['onAnswer'] = ({ code }, id, answer) =>
      setGiven((before) => (draft = answered(before, id, code, answer)));
    return (
      <FormStep
        {...PLAIN}
        page={step}
        step={step}
        definition={definition}
        given={given}
        onAnswer={keep}
        onNext={next}
        onShow={show}
        {...props}
      >
        {({ members, field, problems }) => {
          inCards = problems;
          return members.map(({ id, questions }) => (
            <MemberCard
              key={id}
              summary={[{ text: id }]}
              open={members.length < 5}
              complete={false}
              onToggle={() => undefined}
              testID={`card-${id}`}
            >
              {questions.map((one) => field(one, id))}
            </MemberCard>
          ));
        }}
      </FormStep>
    );
  }
  await renderIn({ language }, <Filling />);
  return { next, show, draft: () => draft, inCards: () => inCards };
}
const press = (testID: string) => userEvent.press(screen.getByTestId(testID));
const errors = () => screen.queryAllByTestId('question-error').map(({ children }) => children[0]);

/** What is said beside one question: in the smallest piece that holds both its field and its label. */
function besideOf(definition: FormDefinition, code: string, language: Language = 'en') {
  const label = withLineEnds(question(definition, code).label[language]);
  let piece = screen.getAllByTestId(`field-${code}`)[0];
  while (piece !== undefined && within(piece).queryAllByText(label).length === 0) {
    piece = piece.parent ?? undefined;
  }
  if (piece === undefined) throw new Error(`Nothing stands around ${code}.`);
  return within(piece)
    .queryAllByTestId('question-error')
    .map(({ children }) => children[0]);
}

const birth = (answer: Answer) => answered(FAMILY, 'p1', 'birth', answer);

describe('Next with something wrong', () => {
  const cases: readonly (readonly [string, Given, FormStepProps['step'], string])[] = [
    ['mandatory_missing', answered(FAMILY, null, 'ration_card', null), 'household', 'ration_card'],
    ['mobile_not_ten_digits', answered(FAMILY, null, 'mobile', '0123'), 'household', 'mobile'],
    ['age_over_120', birth({ age: 121 }), 'members', 'birth'],
    ['date_in_future', birth({ birth_date: '2030-1-1' }), 'members', 'birth'],
    ['no_head', answered(FAMILY, 'p1', 'relation', 'mother'), 'members', 'relation'],
  ];
  it.each(
    (['kn', 'en'] as const).flatMap((language) =>
      cases.map(([code, start, step, beside]) => ({ language, code, start, step, beside })),
    ),
  )(
    'in $language, $code: stays, and says so beside its question',
    async ({ language, code, start, step, beside }) => {
      const { next } = await draw(VERSION_1, start, step, {}, language);
      expect(errors()).toEqual([]);
      await press('next');
      expect(next).not.toHaveBeenCalled();
      const words = translate(language, `check.hard.${code}` as 'check.hard.no_head');
      expect(besideOf(VERSION_1, beside, language)).toEqual([words]);
      expect(errors()).toEqual([words]);
      expect(mockLooks).toEqual([step === 'members' ? `p1 ${beside}` : beside]);
      const label = question(VERSION_1, beside).label[language];
      expect(spoken.mock.calls).toEqual([[`${label}, ${words}`, { queue: true }]]);
    },
  );

  it('shows every problem of the page, moves to the first and speaks only that one', async () => {
    const { next } = await draw(VERSION_1, draftOf({ head_name: 'Uma' }), 'household');
    await press('next');
    expect(next).not.toHaveBeenCalled();
    expect(errors()).toHaveLength(3);
    for (const code of ['sub_community', 'mobile', 'ration_card']) {
      expect(besideOf(VERSION_1, code)).toEqual(['This answer is needed.']);
    }
    expect(mockLooks).toEqual(['sub_community']);
    expect(spoken).toHaveBeenCalledTimes(1);
    // No live region reads the others over it.
    for (const error of screen.getAllByTestId('question-error')) {
      expect(error.props['accessibilityLiveRegion']).toBeUndefined();
      expect(
        within(error.parent as never).getByTestId('icon-error', { includeHiddenElements: true }),
      ).toBeTruthy();
    }
    // Again: the member scrolled away, and is brought back.
    await press('next');
    expect(mockLooks).toEqual(['sub_community', 'sub_community']);
  });

  it('is said before the answers, so that it is in sight above a long list', async () => {
    await draw(VERSION_1, draftOf({}), 'household');
    await press('next');
    const pieces = screen.getAllByTestId(/^(question-error|choice-sc\d+)$/);
    expect(pieces[0]?.props['testID']).toBe('question-error');
    expect(pieces[1]?.props['testID']).toBe('choice-sc01');
  });

  it('scrolls there without a motion', async () => {
    const scrolled = jest.spyOn(ScrollView.prototype, 'scrollTo');
    jest.spyOn(View.prototype as ViewInstance, 'measureLayout').mockImplementation((_to, tell) => {
      tell(0, 640, 288, 90);
    });
    jest.spyOn(ScrollView.prototype as ScrollViewInstance, 'measure').mockImplementation((tell) => {
      tell(0, 80, 320, 340, 0, 80);
    });
    await draw(VERSION_1, draftOf({}), 'household');
    await press('next');
    await pageMoved();
    // The gap above it is the one at the top of the page.
    expect(scrolled.mock.calls).toEqual([[{ y: 640 - space.lg, animated: false }]]);
  });

  it('is never switched off', async () => {
    await draw(VERSION_1, draftOf({}), 'household');
    expect(screen.getByTestId('next')).toBeEnabled();
    await press('next');
    expect(screen.getByTestId('next')).toBeEnabled();
  });

  it('takes a problem away when its answer changes, and when the cause goes elsewhere', async () => {
    const two = {
      ...FAMILY,
      persons: [person('p1', { ...FAMILY.persons[0]?.answers, relation: 'mother' }), person('p2')],
    };
    const { draft } = await draw(VERSION_1, two, 'members');
    await press('next');
    expect(within(screen.getByTestId('card-p1')).getAllByTestId('question-error')).toHaveLength(1);
    // The second person is marked as the head: the first one was never wrong.
    await userEvent.press(within(screen.getByTestId('card-p2')).getByTestId('field-relation'));
    await press('choice-head');
    expect(draft().persons[1]?.answers['relation']).toBe('head');
    expect(within(screen.getByTestId('card-p1')).queryAllByTestId('question-error')).toEqual([]);
  });

  it('asks for the card of the person whose answer comes first', async () => {
    const start = { ...FAMILY, persons: [...FAMILY.persons, person('p2'), person('p3')] };
    const { show } = await draw(VERSION_1, start, 'members');
    await press('next');
    expect(show.mock.calls).toEqual([['p2']]);
    expect(mockLooks).toEqual(['p2 name']);
  });
});

describe('Next while the keyboard is open', () => {
  const FIRST = 'Sub-community, This answer is needed.';
  const TEN_DIGITS = 'A mobile number has ten digits.';
  const keyboard = (is: 'keyboardDidShow' | 'keyboardDidHide') =>
    act(() => {
      DeviceEventEmitter.emit(is, { endCoordinates: { screenY: 300, height: 268 } });
    });
  /** The keyboard takes the focus from its field when the app closes it. */
  let closed: jest.SpyInstance;
  const left = jest.fn();

  /** Types into a field, as a member does who then presses Next. */
  async function typeAndNext(start: Given, testID: string, text: string, step: 'household') {
    const drawn = await draw(ALL_TYPES, start, step, { onLeave: left });
    await fireEvent(screen.getByTestId(testID), 'focus');
    await fireEvent.changeText(screen.getByTestId(testID), text);
    await press('next');
    await pageMoved();
    if (closed.mock.calls.length > 0) await fireEvent(screen.getByTestId(testID), 'blur');
    return drawn;
  }
  beforeEach(async () => {
    left.mockClear();
    closed = jest.spyOn(Keyboard, 'dismiss');
    jest.spyOn(View.prototype as ViewInstance, 'measureLayout').mockImplementation((_to, tell) => {
      tell(0, 100, 288, 24);
    });
    // Of a page above an open keyboard there is so much in sight on a small phone.
    jest.spyOn(ScrollView.prototype as ScrollViewInstance, 'measure').mockImplementation((tell) => {
      const { x, y, width, height }: LayoutRectangle = { x: 0, y: 80, width: 320, height: 84 };
      tell(x, y, width, height, x, y);
    });
    await keyboard('keyboardDidShow');
  });
  afterEach(() => keyboard('keyboardDidHide'));

  it('closes it where the first problem is at another question, and speaks of that alone', async () => {
    const { next, draft } = await typeAndNext(draftOf({}), 'field-mobile', '01234', 'household');
    expect(closed).toHaveBeenCalledTimes(1);
    expect(mockLooks).toEqual(['sub_community']);
    // The field was left through that: what was typed is written, and its problem is shown.
    expect(left.mock.calls).toEqual([[question(ALL_TYPES, 'mobile'), null]]);
    expect(draft().answers['mobile']).toBe('01234');
    expect(besideOf(ALL_TYPES, 'mobile')).toEqual([TEN_DIGITS]);
    expect(spoken.mock.calls).toEqual([[FIRST, { queue: true }]]);
    expect(next).not.toHaveBeenCalled();
  });

  it('leaves it open where the problem is at the field itself', async () => {
    const start = draftOf({ sub_community: 'sc01', head_name: 'Uma' });
    const { draft } = await typeAndNext(start, 'field-mobile', '01234', 'household');
    expect(mockLooks).toEqual(['mobile']);
    expect(closed).not.toHaveBeenCalled();
    expect(besideOf(ALL_TYPES, 'mobile')).toEqual([TEN_DIGITS]);
    expect(spoken.mock.calls).toEqual([[`Mobile number, ${TEN_DIGITS}`, { queue: true }]]);
    // It was said, and is not said once more when the member goes on without a change.
    await fireEvent(screen.getByTestId('field-mobile'), 'blur');
    expect(spoken).toHaveBeenCalledTimes(1);
    expect(draft().answers['mobile']).toBe('01234');
    // Another wrong number is another problem.
    await fireEvent.changeText(screen.getByTestId('field-mobile'), '012345');
    await fireEvent(screen.getByTestId('field-mobile'), 'blur');
    expect(spoken).toHaveBeenCalledTimes(2);
  });

  it('speaks of the first problem alone also where a date is left, which tells it later', async () => {
    const start = draftOf({ head_name: 'Uma', mobile: '0123456789' });
    await typeAndNext(start, 'day', '31', 'household');
    expect(closed).toHaveBeenCalledTimes(1);
    await act(() => new Promise<void>((later) => setTimeout(later, NEXT_BOX_MS)));
    expect(left.mock.calls).toEqual([[question(ALL_TYPES, 'q005'), null]]);
    expect(besideOf(ALL_TYPES, 'q005')).toHaveLength(1);
    expect(spoken.mock.calls).toEqual([[FIRST, { queue: true }]]);
  });
});

describe('a check of the form', () => {
  it('runs when the field is left, and never while it is typed in', async () => {
    await draw(VERSION_1, FAMILY, 'household');
    const field = screen.getByTestId('field-mobile');
    await fireEvent.changeText(field, '01234');
    expect(errors()).toEqual([]);
    await fireEvent(field, 'blur');
    expect(besideOf(VERSION_1, 'mobile')).toEqual(['A mobile number has ten digits.']);
    expect(spoken).toHaveBeenCalledWith('Mobile number, A mobile number has ten digits.', {
      queue: true,
    });
    // The page stays where the member is.
    expect(mockLooks).toEqual([]);
    await fireEvent.changeText(field, '012345');
    expect(errors()).toEqual([]);
  });

  it('comes after the screen was told, which writes what was typed', async () => {
    const left = jest.fn();
    await draw(VERSION_1, FAMILY, 'household', { onLeave: left });
    await fireEvent(screen.getByTestId('field-mobile'), 'blur');
    expect(left.mock.calls).toEqual([[question(VERSION_1, 'mobile'), null]]);
    left.mockClear();
    await draw(VERSION_1, FAMILY, 'members', { onLeave: left });
    await fireEvent(within(screen.getByTestId('card-p1')).getByTestId('field-name'), 'blur');
    expect(left.mock.calls).toEqual([[question(VERSION_1, 'name'), 'p1']]);
  });

  it('does not ask for an answer that was not given yet', async () => {
    await draw(VERSION_1, draftOf({}), 'household');
    await fireEvent(screen.getByTestId('field-mobile'), 'blur');
    await fireEvent(screen.getByTestId('field-head_name'), 'blur');
    expect(errors()).toEqual([]);
  });

  it('an answer that is taken away is taken out of the draft', async () => {
    const start = answered(FAMILY, null, 'q005', '1980-3-5');
    const { draft } = await draw(ALL_TYPES, start, 'household');
    for (const part of ['day', 'month', 'year']) {
      await fireEvent.changeText(screen.getByTestId(part), '');
    }
    expect(draft().answers['q005']).toBeNull();
  });

  it('takes a number in Kannada digits', async () => {
    const { next, draft } = await draw(VERSION_1, FAMILY, 'household');
    await fireEvent.changeText(screen.getByTestId('field-mobile'), '೦೧೨೩೪೫೬೭೮೯');
    await fireEvent(screen.getByTestId('field-mobile'), 'blur');
    await press('next');
    expect(errors()).toEqual([]);
    expect(next).toHaveBeenCalledTimes(1);
    expect(finalAnswers(VERSION_1, draft(), TODAY, []).answers['mobile']).toBe('0123456789');
  });
});

describe('after an answer of one tap', () => {
  it('the page moves to the next question without an answer', async () => {
    await draw(VERSION_1, answered(FAMILY, null, 'ration_card', null), 'household');
    await press('choice-bpl');
    expect(mockLooks).toEqual(['income_band']);
    // A changed answer is not a new one: the member is where they want to be.
    await press('choice-apl');
    expect(mockLooks).toEqual(['income_band']);
  });

  it('to one that the answer has just brought up', async () => {
    await draw(VERSION_1, answered(FAMILY, null, 'sub_community', null), 'household');
    expect(screen.queryByTestId('field-sub_community_other')).toBeNull();
    await press('choice-other');
    expect(screen.getByTestId('field-sub_community_other')).toBeOnTheScreen();
    expect(mockLooks).toEqual(['sub_community_other']);
  });

  it('only once the draft holds the answer, which can take a moment', async () => {
    let arrives: () => void = () => undefined;
    function Slow() {
      const [given, setGiven] = useState(answered(FAMILY, null, 'sub_community', null));
      return (
        <FormStep
          {...PLAIN}
          page="household"
          step="household"
          definition={VERSION_1}
          given={given}
          onAnswer={({ code }, id, answer) => {
            arrives = () => setGiven((before) => answered(before, id, code, answer));
          }}
        />
      );
    }
    await renderIn({ language: 'en' }, <Slow />);
    await press('choice-other');
    expect(mockLooks).toEqual([]);
    await act(() => arrives());
    expect(mockLooks).toEqual(['sub_community_other']);
  });

  it('past those that are answered, and within the same person', async () => {
    const start = {
      ...FAMILY,
      persons: [
        person('p1', { name: 'Uma', birth: { age: 40 }, lives_where: 'here' }),
        person('p2'),
      ],
    };
    await draw(VERSION_1, start, 'members');
    const first = within(screen.getByTestId('card-p1'));
    await userEvent.press(first.getByTestId('field-relation'));
    await press('choice-spouse');
    await userEvent.press(first.getByTestId('choice-female'));
    // Name, age and "lives here" stand already.
    expect(mockLooks).toEqual(['p1 gender', 'p1 marital_status']);
  });

  it('and not once more when a card is folded and opened again', async () => {
    let setOpen: (open: boolean) => void = () => undefined;
    function Folding() {
      const [given, setGiven] = useState(draftOf({}, person('p1', { name: 'Uma' })));
      const [open, set] = useState(true);
      setOpen = set;
      return (
        <FormStep
          {...PLAIN}
          page="members"
          step="members"
          asks={({ code }) => code === 'name' || code === 'relation'}
          definition={VERSION_1}
          given={given}
          onAnswer={({ code }, id, answer) =>
            setGiven((before) => answered(before, id, code, answer))
          }
        >
          {({ members, field }) =>
            open ? members.map(({ id, questions }) => questions.map((one) => field(one, id))) : null
          }
        </FormStep>
      );
    }
    await renderIn({ language: 'en' }, <Folding />);
    await press('next');
    await press('field-relation');
    await press('choice-head');
    expect(mockLooks).toEqual(['p1 relation']);
    await act(() => setOpen(false));
    await act(() => setOpen(true));
    expect(screen.getByTestId('field-relation')).toBeOnTheScreen();
    expect(mockLooks).toEqual(['p1 relation']);
  });

  it('and the second tap of a double tap answers nothing there', async () => {
    const start = answered(FAMILY, null, 'sub_community', null);
    const { draft } = await draw(ALL_TYPES, start, 'household');
    const holdStill = () => jest.spyOn(performance, 'now').mockReturnValue((now += SECOND_TAP_MS));
    holdStill();
    await press('choice-sc01');
    expect(mockLooks).toEqual(['q002']);
    await press('choice-bicycle');
    expect(draft().answers).toMatchObject({ sub_community: 'sc01' });
    expect(draft().answers).not.toHaveProperty('q002');
    // One tick after another is meant, however fast.
    holdStill();
    await press('choice-bicycle');
    await press('choice-motorcycle');
    expect(draft().answers).toMatchObject({ q002: ['bicycle', 'motorcycle'] });
  });

  it('nor in the card of a person', async () => {
    const start = { ...FAMILY, persons: [person('p1', { name: 'Uma', birth: { age: 40 } })] };
    const { draft } = await draw(VERSION_1, start, 'members');
    await press('field-relation');
    jest.spyOn(performance, 'now').mockReturnValue((now += SECOND_TAP_MS));
    await press('choice-spouse');
    expect(mockLooks).toEqual(['p1 gender']);
    await press('choice-female');
    expect(draft().persons[0]?.answers).not.toHaveProperty('gender');
  });

  it('nowhere after the last one, nor while something is typed or ticked', async () => {
    await draw(ALL_TYPES, FAMILY, 'household');
    await press('choice-yes');
    await fireEvent.changeText(screen.getByTestId('field-head_name'), 'U');
    await press('choice-bicycle');
    expect(mockLooks).toEqual([]);
  });
});

describe('a question that the screen wants to show', () => {
  const beginsAt = (at: string, person: string | null = null) => ({ look: { at, person } });

  it('comes into sight, with the card of its person and what is wrong with it', async () => {
    const start = birth({ age: 121 });
    const { show } = await draw(VERSION_1, start, 'members', beginsAt('birth', 'p1'));
    expect(mockLooks).toEqual(['p1 birth']);
    expect(show.mock.calls).toEqual([['p1']]);
    const problem = translate('en', 'check.hard.age_over_120');
    expect(errors()).toEqual([problem]);
    expect(spoken.mock.calls).toEqual([[expect.stringContaining(problem), { queue: true }]]);
  });

  it('has only its own problem shown, and none where nothing is wrong', async () => {
    const start = answered(FAMILY, null, 'mobile', '0123');
    const { show } = await draw(VERSION_1, start, 'household', beginsAt('ration_card'));
    expect(mockLooks).toEqual(['ration_card']);
    expect(errors()).toEqual([]);
    expect(show).not.toHaveBeenCalled();
    expect(spoken).not.toHaveBeenCalled();
  });

  it('is looked for once, and again for each new object', async () => {
    const page = (look: FormStepProps['look']) => (
      <FormStep
        page="household"
        title="gallery.title"
        state="ready"
        offline={false}
        step="household"
        definition={VERSION_1}
        given={FAMILY}
        today={TODAY}
        passed={[]}
        onAnswer={jest.fn()}
        onNext={jest.fn()}
        look={look}
      />
    );
    const look = { at: 'mobile', person: null };
    const { rerender } = await renderIn({}, page(look));
    await rerender(page(look));
    expect(mockLooks).toEqual(['mobile']);
    await rerender(page({ ...look }));
    await rerender(page(null));
    expect(mockLooks).toEqual(['mobile', 'mobile']);
  });
});

it('an option can be left out for one person, and is still offered to another', async () => {
  const start = draftOf({}, person('p1'), person('p2'));
  const leavesOut: FormStepProps['leavesOut'] = ({ code }, id) =>
    code === 'relation' && id !== 'p1' ? ['head'] : [];
  await draw(VERSION_1, start, 'members', { leavesOut });
  const offered = async (at: number) => {
    const field = screen.getAllByTestId('field-relation')[at];
    if (field === undefined) throw new Error('no field');
    await userEvent.press(field);
    const heads = screen.queryAllByTestId('choice-head').length;
    await press('close');
    return heads;
  };
  expect([await offered(0), await offered(1)]).toEqual([1, 0]);
});

describe('the soft checks', () => {
  const many = Array.from({ length: 15 }, (_, at) =>
    person(`c${at}`, {
      name: at === 0 ? 'ಮಾದರಿ ಹೆಸರು' : `ಮಗ ${at}`,
      relation: 'son',
      gender: 'male',
      birth: { age: 2 },
      lives_where: 'here',
    }),
  );
  const [head] = birth({ age: 16 }).persons;
  const young: Given = {
    ...FAMILY,
    persons: [person('p1', { ...head?.answers, studying: 'no', marital_status: null }), ...many],
  };

  it.each<[string, Given, FormStepProps['step']]>([
    ['mobile_on_phone', FAMILY, 'household'],
    ['family_over_15', young, 'members'],
    ['head_under_18', young, 'members'],
    ['same_name_twice', young, 'members'],
  ])(
    '%s: one line in the sheet, passed with one tap, and in the flags',
    async (code, start, step) => {
      const { next, draft } = await draw(VERSION_1, start, step, { isOnThisPhone: () => true });
      expect(screen.queryByTestId('soft-checks')).toBeNull();
      await press('next');
      expect(next).not.toHaveBeenCalled();
      expect(errors()).toEqual([]);
      expect(screen.getAllByTestId(`soft-${code}`)).toHaveLength(1);
      expect(screen.getAllByTestId('continue-anyway')).toHaveLength(1);
      await press('continue-anyway');
      expect(next).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId('soft-checks')).toBeNull();
      const [[passed]] = next.mock.calls as [[readonly SoftProblem[]]];
      expect(finalAnswers(VERSION_1, draft(), TODAY, passed).flags).toContain(code);
    },
  );

  it('stand in one sheet together, and are not asked about again once passed', async () => {
    const { next } = await draw(VERSION_1, young, 'members');
    await press('next');
    expect(screen.getAllByTestId(/^soft-(?!checks)/)).toHaveLength(3);
    await press('continue-anyway');
    const [[passed]] = next.mock.calls as [[readonly SoftProblem[]]];

    const again = await draw(VERSION_1, young, 'members', { passed });
    await press('next');
    expect(again.next.mock.calls).toEqual([[[]]]);
  });

  it('lead back to the page where the member wants to look again', async () => {
    const { next } = await draw(VERSION_1, FAMILY, 'household', { isOnThisPhone: () => true });
    await press('next');
    await press('close');
    expect(screen.queryByTestId('soft-checks')).toBeNull();
    expect(next).not.toHaveBeenCalled();
  });

  it('wait until nothing is wrong any more', async () => {
    const start = answered(FAMILY, null, 'ration_card', null);
    await draw(VERSION_1, start, 'household', { isOnThisPhone: () => true });
    await press('next');
    expect(screen.queryByTestId('soft-checks')).toBeNull();
    expect(errors()).toHaveLength(1);
  });
});

describe('a page', () => {
  it('goes on when nothing is wrong', async () => {
    const { next } = await draw(VERSION_1, FAMILY, 'household');
    await press('next');
    expect(next.mock.calls).toEqual([[[]]]);
    expect(spoken).not.toHaveBeenCalled();
  });

  it('says its step of the five, and has its questions in one scroll, the open ones last', async () => {
    await draw(VERSION_1, FAMILY, 'household');
    expect(screen.getByText('Step 3 of 5')).toBeOnTheScreen();
    const codes = screen.getAllByTestId(/^field-/).map(({ props }) => props['testID'] as string);
    expect(codes).toEqual(
      [
        ...['sub_community', 'head_name', 'mobile', 'ration_card'],
        ...['income_band', 'house_ownership', 'house_type', 'land'],
      ].map((code) => `field-${code}`),
    );
  });

  it('can hold a part of the questions, and answers for that part alone', async () => {
    const start = answered(draftOf({ q002: ['none'] }), null, 'head_name', 'Uma');
    const { next } = await draw(ALL_TYPES, start, 'household', { asks: ({ core }) => !core });
    expect(screen.queryByTestId('field-head_name')).toBeNull();
    await press('next');
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('tells the cards what is open in each, before the member is told', async () => {
    const start = draftOf({}, person('p1', { name: 'Uma', relation: 'head' }), person('p2'));
    const { inCards } = await draw(VERSION_1, start, 'members');
    expect(errors()).toEqual([]);
    expect(inCards().map(({ question: code, person: id }) => `${id} ${code}`)).toEqual([
      ...['gender', 'birth', 'lives_where'].map((code) => `p1 ${code}`),
      ...['name', 'relation', 'gender', 'birth', 'lives_where'].map((code) => `p2 ${code}`),
    ]);
  });

  it('takes what its screen says of it: help, the words of Next, the last sub-community', async () => {
    const help = jest.fn();
    await draw(VERSION_1, FAMILY, 'household', {
      onHelp: help,
      nextWords: 'form.continue_anyway',
      lastSubCommunity: 'sc04',
    });
    await userEvent.press(screen.getByRole('button', { name: 'Help' }));
    expect(help).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('next')).toHaveAccessibleName('Continue anyway');
    expect(screen.getAllByRole('radio')[0]).toHaveAccessibleName('Sub-community 04');
  });

  it('can end in another act than Next, which takes no second tap while it is under way', async () => {
    const { next } = await draw(VERSION_1, FAMILY, 'review', {
      nextWords: 'glossary.save',
      nextID: 'save',
    });
    expect(screen.queryByTestId('next')).toBeNull();
    await press('save');
    expect(next).toHaveBeenCalledTimes(1);
    await act(() => screen.unmount());
    const { next: again } = await draw(VERSION_1, FAMILY, 'review', { nextBusy: true });
    expect(screen.getByTestId('next')).toBeBusy();
    await press('next');
    expect(again).not.toHaveBeenCalled();
  });

  it('can also ask a part of what is asked of a person', async () => {
    const start = draftOf({ respondent: 'p1' }, person('p1', { relation: 'head' }));
    const { next } = await draw(ALL_TYPES, start, 'members', {
      asks: ({ code }) => code === 'relation' || code === 'respondent',
    });
    const card = within(screen.getByTestId('card-p1'));
    expect(card.getAllByTestId(/^field-/).map(({ props }) => props['testID'])).toEqual([
      'field-relation',
    ]);
    await press('next');
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('raises nothing about a question that stands on another page', async () => {
    const { next } = await draw(VERSION_1, FAMILY, 'household', {
      isOnThisPhone: () => true,
      asks: ({ code }) => code !== 'mobile',
    });
    await press('next');
    expect(screen.queryByTestId('soft-checks')).toBeNull();
    expect(next).toHaveBeenCalledWith([]);
  });

  it('offers the whole family where it asks who, or those whom the screen names', async () => {
    const persons = [person('p1', { name: 'Uma' }), person('p2', { name: ' ' }), person('p3')];
    const offered = () =>
      within(screen.getByTestId('field-respondent'))
        .getAllByRole('radio')
        .map(({ props }) => props['accessibilityLabel'] as string);
    await draw(VERSION_1, { ...FAMILY, persons }, 'members');
    expect(offered()).toEqual(['Uma', 'Person 2', 'Person 3']);
    const people = [{ id: 'p1', words: { text: 'Uma' }, names: ['Uma'] }];
    await draw(VERSION_1, { ...FAMILY, persons }, 'members', { people });
    expect(offered()).toEqual(['Uma']);
  });

  it('shows no Next while an answer could not be kept', async () => {
    const error = { what: 'household.not_kept', onRetry: () => undefined } as const;
    await draw(VERSION_1, FAMILY, 'household', { state: 'error', error });
    expect(screen.queryByTestId('next')).toBeNull();
    expect(screen.queryByTestId('field-mobile')).toBeNull();
  });

  it('begins without a problem shown, whatever the page before it showed', async () => {
    const page = (name: string) => (
      <FormStep
        {...PLAIN}
        page={name}
        step="household"
        definition={VERSION_1}
        given={draftOf({})}
        onAnswer={() => undefined}
      />
    );
    const { rerender } = await renderIn({ language: 'en' }, page('household'));
    await press('next');
    expect(errors()).toHaveLength(4);
    await rerender(page('household'));
    expect(errors()).toHaveLength(4);
    await rerender(page('added'));
    expect(errors()).toHaveLength(0);
  });
});
