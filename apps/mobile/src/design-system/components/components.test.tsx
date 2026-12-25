import { act, fireEvent, screen, userEvent, within } from '@testing-library/react-native';
import { useState, type ReactElement } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { choose, renderIn, scalePhone } from '@/dev/render';
import type { Words } from '@/i18n';

import { AppText } from '../base/AppText';
import { SECOND_TAP_MS } from '../base/second-tap';
import { iconPaths } from '../icons/paths';
import { ErrorState } from '../states/ErrorState';
import { ForcedStateContext, type ShownState } from '../states/forced-state';
import { LoadingState, SLOW_AFTER_MS } from '../states/LoadingState';
import { ScreenStates } from '../states/ScreenStates';
import { SuccessState } from '../states/SuccessState';
import { type } from '../tokens';

import { MainButton, TextButton } from './actions/buttons';
import { RiskyActionSheet, type RiskyActionSheetProps } from './actions/RiskyActionSheet';
import { ChoiceRows, TickRows, type Option } from './choices/ChoiceRow';
import { ChosenField } from './choices/ChosenField';
import { SearchPicker } from './choices/SearchPicker';
import { ShortChips } from './choices/ShortChips';
import { DateOrAgeField, NO_DATE_OR_AGE } from './entry/DateOrAgeField';
import { NumberField } from './entry/NumberField';
import { OtpField } from './entry/OtpField';
import { PinPad } from './entry/PinPad';
import { TextField } from './entry/TextField';
import { Figure } from './feedback/figures';
import { STATUS, StatusPill, type Status } from './feedback/StatusPill';
import { AreaShapes } from './map/AreaShapes';
import { initialsOf } from './people/initials';
import { MemberCard } from './records/MemberCard';
import { RecordComparison } from './records/RecordComparison';
import { RecordSummary } from './records/RecordSummary';
import { ReviewRow } from './records/ReviewRow';
import { StateChips } from './records/StateChips';
import { BottomSheet } from './structure/BottomSheet';
import { Card } from './structure/Card';
import { Dialog } from './structure/Dialog';
import { ListRow } from './structure/ListRow';
import { TabBar } from './structure/TabBar';
import { TopBar } from './structure/TopBar';

const nothing = () => undefined;

// Time goes on between two taps, from one test to the next too. `second-tap.test.ts` tests two in
// a hurry.
let now = 0;
beforeEach(async () => {
  await act(() => choose({ language: 'en', theme: 'light', textSize: 'normal' }));
  jest.spyOn(performance, 'now').mockImplementation(() => (now += SECOND_TAP_MS));
});
afterEach(() => jest.restoreAllMocks());

const DAYS: readonly Option<'monday' | 'tuesday'>[] = [
  { id: 'monday', words: 'gallery.monday' },
  { id: 'tuesday', words: 'gallery.tuesday' },
];

const COUNTS = { draft: 2, onThisPhone: 3, sent: 1204, needsAttention: 0 } as const;

const TABS = [
  { id: 'news', icon: 'news', words: 'glossary.tab_news' },
  { id: 'home', icon: 'home', words: 'glossary.tab_home' },
] as const;

describe('status', () => {
  it.each(Object.keys(STATUS) as Status[])(
    '%s has its own icon and its own word',
    async (status) => {
      await renderIn({}, <StatusPill status={status} />);
      const pill = within(screen.getByTestId(`status-${status}`));
      expect(
        pill.getByTestId(`icon-${STATUS[status].icon}`, { includeHiddenElements: true }),
      ).toBeTruthy();
      expect(pill.getByText(/\S/)).toBeOnTheScreen();
    },
  );

  it('cannot be told apart by colour alone: no icon and no word stands twice', () => {
    const looks = Object.values(STATUS);
    expect(new Set(looks.map(({ icon }) => iconPaths[icon])).size).toBe(looks.length);
    expect(new Set(looks.map(({ words }) => words)).size).toBe(looks.length);
  });

  it('refuses a pill given a colour in place of a status', () => {
    // @ts-expect-error: the type check is the test; `tsc` fails if this ever compiles.
    const pill = <StatusPill tone="success" />;
    expect(pill).toBeTruthy();
  });
});

describe('takes no tap right after another, for the page has moved under it:', () => {
  const pressed = jest.fn();
  const rows = { label: 'gallery.days', options: DAYS, value: null, onChange: pressed } as const;

  it.each<[string, 'radio' | 'button' | 'tab', ReactElement]>([
    ['a row with an answer', 'radio', <ChoiceRows key="row" {...rows} />],
    ['a chip', 'radio', <ShortChips key="chip" {...rows} />],
    [
      'a row that opens a page',
      'button',
      <ListRow key="open" title="gallery.days" onPress={pressed} />,
    ],
    ['a tab', 'tab', <TabBar key="tab" tabs={TABS} selected="home" onSelect={pressed} />],
    [
      'Back, which would go two pages back',
      'button',
      <TopBar key="back" title="gallery.days" onBack={pressed} />,
    ],
    [
      'a button of words alone, as Close of a sheet',
      'button',
      <TextButton key="words" words="common.close" onPress={pressed} />,
    ],
    [
      'the field that opens a list',
      'button',
      <ChosenField key="field" label="gallery.days" chosen={undefined} onPress={pressed} />,
    ],
    [
      'an answer on Review',
      'button',
      <ReviewRow key="review" question="gallery.name" answer={{ text: 'x' }} onChange={pressed} />,
    ],
    [
      'a household in a list',
      'button',
      <RecordSummary
        key="record"
        title="gallery.name"
        lines={[]}
        status="sent"
        onPress={pressed}
      />,
    ],
    [
      'the state that a list is narrowed to, which would show all again',
      'button',
      <StateChips key="chips" counts={COUNTS} chosen={null} onChoose={pressed} />,
    ],
    [
      'the head of a card, which would fold again',
      'button',
      <MemberCard key="card" summary={[]} open={false} complete onToggle={pressed}>
        {null}
      </MemberCard>,
    ],
  ])('%s', async (_, role, row) => {
    pressed.mockClear();
    await renderIn({}, row);
    jest.spyOn(performance, 'now').mockReturnValue((now += SECOND_TAP_MS));
    const [first] = screen.getAllByRole(role);
    for (let taps = 0; taps < 2; taps += 1) await userEvent.press(first as never);
    expect(pressed).toHaveBeenCalledTimes(1);
  });
});

describe('choices', () => {
  it('one answer: nothing is chosen until the member chooses', async () => {
    const chosen = jest.fn();
    await renderIn(
      {},
      <ChoiceRows label="gallery.days" options={DAYS} value={null} onChange={chosen} />,
    );
    for (const row of screen.getAllByRole('radio')) expect(row).not.toBeChecked();
    await userEvent.press(screen.getByRole('radio', { name: 'Tuesday' }));
    expect(chosen).toHaveBeenCalledWith('tuesday');
  });

  it('one answer: the rows stay inside their group on Android, where the flows look', async () => {
    await renderIn(
      {},
      <ChoiceRows
        label="gallery.days"
        options={DAYS}
        value={null}
        onChange={nothing}
        testID="field-day"
      />,
    );
    expect(screen.getByTestId('field-day')).toHaveProp('collapsable', false);
  });

  it('several answers: a press adds one and takes one away', async () => {
    const changed = jest.fn();
    await renderIn(
      {},
      <TickRows label="gallery.days" options={DAYS} value={['monday']} onChange={changed} />,
    );
    expect(screen.getByRole('checkbox', { name: 'Monday' })).toBeChecked();
    await userEvent.press(screen.getByRole('checkbox', { name: 'Tuesday' }));
    await userEvent.press(screen.getByRole('checkbox', { name: 'Monday' }));
    expect(changed.mock.calls).toEqual([[['monday', 'tuesday']], [[]]]);
  });

  it('several answers: takes every tap, for the page stays where it is', async () => {
    const changed = jest.fn();
    await renderIn(
      {},
      <TickRows label="gallery.days" options={DAYS} value={[]} onChange={changed} />,
    );
    jest.spyOn(performance, 'now').mockReturnValue(0);
    await userEvent.press(screen.getByRole('checkbox', { name: 'Monday' }));
    await userEvent.press(screen.getByRole('checkbox', { name: 'Tuesday' }));
    expect(changed.mock.calls).toEqual([[['monday']], [['tuesday']]]);
  });

  it('a long list: recent picks first, then what the search finds, then the choice', async () => {
    const chosen = jest.fn();
    const searched = jest.fn();
    await renderIn(
      {},
      <SearchPicker
        label="glossary.village"
        value={null}
        onChange={chosen}
        onSearch={searched}
        found={DAYS}
        recent={DAYS.slice(1)}
        testID="picker"
      />,
    );
    await userEvent.press(screen.getByTestId('picker'));
    expect(screen.getAllByRole('radio').map((row) => row.props['accessibilityLabel'])).toEqual([
      'Tuesday',
      'Monday',
      'Tuesday',
    ]);
    await fireEvent.changeText(screen.getByTestId('picker-search'), 'mon');
    expect(searched).toHaveBeenLastCalledWith('mon');
    expect(screen.queryByText('Chosen before')).toBeNull();

    await userEvent.press(screen.getByRole('radio', { name: 'Monday' }));
    expect(chosen).toHaveBeenCalledWith(DAYS[0]);
    expect(screen.queryByTestId('picker-search')).toBeNull();
  });
});

describe('fields', () => {
  it('say in words what is required and what is wrong, and to a screen reader too', async () => {
    await renderIn(
      {},
      <TextField
        label="gallery.name"
        required
        error="gallery.name_missing"
        value=""
        onChange={nothing}
      />,
    );
    expect(screen.getByText('required')).toBeOnTheScreen();
    expect(screen.getByLabelText('Name').props['accessibilityHint']).toBe('Write the name first.');
    expect(screen.getByTestId('question-error').props['accessibilityLiveRegion']).toBe('assertive');
  });

  it('keep a name as it is typed, and let no keyboard correct it', async () => {
    const typed = jest.fn();
    await renderIn({}, <TextField label="gallery.name" kind="name" value="" onChange={typed} />);
    const field = screen.getByLabelText('Name');
    expect(field.props).toMatchObject({ autoCorrect: false, spellCheck: false });
    await fireEvent.changeText(field, ' ಲಕ್ಷ್ಮೀ  ೧ ');
    expect(typed).toHaveBeenCalledWith(' ಲಕ್ಷ್ಮೀ  ೧ ');
  });

  it('a number takes Kannada digits and drops what is no digit', async () => {
    const typed = jest.fn();
    await renderIn({}, <NumberField label="gallery.house_number" value="" onChange={typed} />);
    await fireEvent.changeText(screen.getByLabelText('House number'), '೪2-a');
    expect(typed).toHaveBeenCalledWith('42');
  });

  it('the code is one box that the phone can fill, also from a pasted message', async () => {
    const typed = jest.fn();
    await renderIn({}, <OtpField label="gallery.code" value="" onChange={typed} testID="otp" />);
    const field = screen.getByTestId('otp');
    expect(field.props).toMatchObject({
      autoComplete: 'one-time-code',
      textContentType: 'oneTimeCode',
    });
    await fireEvent.changeText(field, '123 4567');
    expect(typed).toHaveBeenCalledWith('123456');
  });

  it('age stands before the date of birth, and each part is given by itself', async () => {
    const given = jest.fn();
    await renderIn(
      {},
      <DateOrAgeField label="gallery.age_or_birth" value={NO_DATE_OR_AGE} onChange={given} />,
    );
    const labels = ['age', 'day', 'month', 'year'];
    const order = screen
      .getAllByTestId(/^(age|day|month|year)$/)
      .map(({ props }) => props['testID'] as string);
    expect(order).toEqual(labels);
    await fireEvent.changeText(screen.getByTestId('year'), '೧೯೬೮');
    expect(given).toHaveBeenCalledWith({ ...NO_DATE_OR_AGE, year: '1968' });
  });

  it('the PIN pad says how many digits are in, never which, and stops at the last', async () => {
    function Pad() {
      const [value, setValue] = useState('');
      return <PinPad label="gallery.pin" length={2} value={value} onChange={setValue} />;
    }
    await renderIn({}, <Pad />);
    for (const digit of ['7', '0', '9']) await userEvent.press(screen.getByTestId(`pin-${digit}`));
    expect(screen.getByText('2 of 2 digits entered')).toBeOnTheScreen();
    // Each stands on its key and nowhere else, and nobody who listens is told of them.
    for (const digit of ['7', '0']) expect(screen.getAllByText(digit)).toHaveLength(1);
    expect(screen.queryAllByText(/70/)).toHaveLength(0);
    expect(screen.queryAllByLabelText(/70/)).toHaveLength(0);
    await userEvent.press(screen.getByTestId('pin-erase'));
    expect(screen.getByText('1 of 2 digits entered')).toBeOnTheScreen();
  });
});

describe('what is read aloud by itself', () => {
  const said = jest.mocked(AccessibilityInfo.announceForAccessibilityWithOptions);
  const asked = (error: Words) => (
    <TextField label="gallery.name" error={error} value="" onChange={nothing} />
  );
  beforeEach(() => said.mockClear());

  it('is told to an iPhone when it appears and when it changes, each time once', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const { rerender } = await renderIn({}, asked('gallery.name_missing'));
    await act(() => choose({ theme: 'dark' }));
    expect(said.mock.calls).toEqual([['Write the name first.', { queue: true }]]);
    await rerender(asked({ text: 'Sample problem' }));
    expect(said.mock.calls.slice(1)).toEqual([['Sample problem', { queue: true }]]);
    await rerender(<SuccessState words={{ text: 'Sample success' }} />);
    expect(said.mock.calls.slice(2)).toEqual([['Sample success', { queue: true }]]);
  });

  it('is left to Android, which knows live regions', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await renderIn({}, asked('gallery.name_missing'));
    expect(screen.getByTestId('question-error')).toHaveProp('accessibilityLiveRegion', 'assertive');
    expect(said).not.toHaveBeenCalled();
  });
});

it('a success says its lines, then the reference, and then what comes next', async () => {
  await renderIn(
    {},
    <SuccessState
      words={{ text: 'Saved' }}
      lines={[{ text: 'Thank you' }, { text: 'Three so far' }]}
      reference="K7M2-QD"
      detail={{ text: 'Sent later' }}
    />,
  );
  expect(screen.getAllByText(/./).map(({ children }) => children[0])).toEqual([
    'Saved',
    'Thank you',
    'Three so far',
    'Reference',
    'K7M2-QD',
    'Sent later',
  ]);
});

describe('actions', () => {
  it('a busy button cannot be pressed a second time', async () => {
    const pressed = jest.fn();
    await renderIn({}, <MainButton words="gallery.saving" busy onPress={pressed} />);
    await userEvent.press(screen.getByRole('button'));
    expect(pressed).not.toHaveBeenCalled();
    expect(screen.getByRole('button')).toBeBusy();
  });

  it('a risky action asks for a reason from its list, and passes it on', async () => {
    const confirmed = jest.fn();
    await renderIn(
      {},
      <RiskyActionSheet
        open
        title="gallery.remove_question"
        changes={['gallery.change_entries']}
        reasons={[{ id: 'moved', words: 'gallery.reason_moved' }]}
        confirm="gallery.remove"
        onConfirm={confirmed}
        onClose={nothing}
      />,
    );
    expect(screen.getByText('You can no longer add families.')).toBeOnTheScreen();
    await userEvent.press(screen.getByTestId('risky-action-confirm'));
    expect(confirmed).not.toHaveBeenCalled();
    expect(screen.getByText('Choose a reason first.')).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('radio', { name: 'Moved to another place' }));
    await userEvent.press(screen.getByTestId('risky-action-confirm'));
    expect(confirmed).toHaveBeenCalledWith('moved');
  });

  it('its last step stands where the reasons were, under what will change', async () => {
    const sheet = (proof?: RiskyActionSheetProps<'moved'>['proof']) => (
      <RiskyActionSheet
        open
        title="gallery.remove_question"
        changes={['gallery.change_entries']}
        reasons={[{ id: 'moved', words: 'gallery.reason_moved' }]}
        confirm="gallery.remove"
        onConfirm={nothing}
        onClose={nothing}
        proof={proof}
      />
    );
    const reason = () => screen.queryByRole('radio', { name: 'Moved to another place' });
    const drawn = await renderIn({}, sheet());
    await userEvent.press(screen.getByRole('radio', { name: 'Moved to another place' }));

    const again = <MainButton words="common.try_again" onPress={nothing} testID="again" />;
    await drawn.rerender(sheet({ content: <AppText words="gallery.days" />, action: again }));
    expect(screen.getByText('You can no longer add families.')).toBeOnTheScreen();
    expect(screen.getByTestId('again')).toBeOnTheScreen();
    expect([reason(), screen.queryByTestId('risky-action-confirm')]).toEqual([null, null]);
    // It can also have no button of its own, as with the pad for the PIN.
    await drawn.rerender(sheet({ content: <AppText words="gallery.days" /> }));
    expect(screen.queryByTestId('risky-action-confirm')).toBeNull();

    // Back at the reasons, the one that was chosen is still chosen.
    await drawn.rerender(sheet());
    expect(reason()).toBeChecked();
    expect(screen.getByTestId('risky-action-confirm')).toBeEnabled();
  });
});

it('a card and a dialog hold what stands on them, on a phone too, where the flows look', async () => {
  await renderIn(
    {},
    <>
      <Card testID="card">{null}</Card>
      <Dialog
        open
        title="gallery.days"
        body="gallery.days"
        actions={null}
        onClose={nothing}
        testID="dialog"
      />
    </>,
  );
  for (const one of ['card', 'dialog']) {
    expect(screen.getByTestId(one)).toHaveProp('collapsable', false);
  }
});

it('a dialog has a smaller title at 200 percent, where a long name needs the width', async () => {
  const title = { text: 'Discard the draft for Krishnamurthy?' };
  await renderIn(
    { textSize: 'extraLarge' },
    <Dialog open title={title} body="gallery.days" actions={null} onClose={nothing} />,
  );
  const sizeOf = (role: 'heading' | 'labelStrong', scale: number) => ({
    fontSize: type[role].size * scale,
  });
  expect(screen.getByRole('header')).toHaveStyle(sizeOf('heading', 1.3));
  await act(() => scalePhone(2));
  // On 320 points the word is 281 wide as a heading and 250 as this. The box has 256 for it.
  expect(screen.getByRole('header')).toHaveStyle(sizeOf('labelStrong', 2));
});

describe('a sheet', () => {
  it('has Close under its title at 200 percent, and beside it at every size of the app', async () => {
    await renderIn(
      { textSize: 'extraLarge' },
      <BottomSheet open title="gallery.days" onClose={nothing}>
        {null}
      </BottomSheet>,
    );
    const head = () => screen.getByTestId('close').parent;
    expect(head()).toHaveStyle({ flexDirection: 'row' });
    await act(() => scalePhone(2));
    expect(head()).not.toHaveStyle({ flexDirection: 'row' });
    expect(screen.getByRole('header').parent?.parent).toBe(head());
  });
});

describe('the states that a list is narrowed to', () => {
  const chips = () => screen.getAllByTestId(/^chip-/);
  const draw = (chosen: Status | null, chose = jest.fn()) =>
    renderIn({}, <StateChips counts={COUNTS} chosen={chosen} onChoose={chose} testID="chips" />);

  it('have each their icon, their word and their number, and are told so', async () => {
    await draw(null);
    expect(chips().map(({ props }) => props['accessibilityLabel'] as string)).toEqual([
      'Draft, 2',
      'On this phone, 3',
      'Sent, 1,204',
      'Needs attention, 0',
    ]);
    for (const [at, status] of (Object.keys(STATUS) as Status[]).entries()) {
      const chip = within(chips()[at]!);
      const { icon } = STATUS[status];
      expect(chip.getByTestId(`icon-${icon}`, { includeHiddenElements: true })).toBeTruthy();
      expect(chips()[at]).not.toBeSelected();
    }
  });

  it('are narrowed by a tap, and show all again by a tap on the same', async () => {
    const chose = jest.fn();
    const { rerender } = await draw(null, chose);
    await userEvent.press(screen.getByTestId('chip-sent'));
    expect(chose.mock.calls).toEqual([['sent']]);
    await rerender(<StateChips counts={COUNTS} chosen="sent" onChoose={chose} />);
    expect(screen.getByTestId('chip-sent')).toBeSelected();
    // Not by the colour alone.
    const closes = screen.getAllByTestId('icon-close', { includeHiddenElements: true });
    expect(closes).toHaveLength(1);
    await userEvent.press(screen.getByTestId('chip-sent'));
    await userEvent.press(screen.getByTestId('chip-draft'));
    expect(chose.mock.calls.slice(1)).toEqual([[null], ['draft']]);
  });

  it('let the number go under the word, where a small phone has no room for both', async () => {
    await draw(null);
    for (const chip of chips()) {
      const beside = within(chip).getByText(/^[\d,]+$/).parent;
      expect(beside).toHaveStyle({ flexDirection: 'row', flexWrap: 'wrap', flexShrink: 1 });
    }
  });

  it('stand under each other at 200 percent, and beside each other at every size of the app', async () => {
    await renderIn(
      { textSize: 'extraLarge' },
      <StateChips counts={COUNTS} chosen={null} onChoose={nothing} testID="chips" />,
    );
    expect(screen.getByTestId('chips')).toHaveStyle({ flexDirection: 'row', flexWrap: 'wrap' });
    await act(() => scalePhone(2));
    expect(screen.getByTestId('chips')).not.toHaveStyle({ flexDirection: 'row' });
  });
});

describe('figures and records', () => {
  it('a household in a list says all that it shows, and one without a page is no button', async () => {
    const record = {
      title: { text: 'R. Sudha' },
      lines: [{ text: 'Sample' }, { text: 'K7FM-0001' }],
      status: 'sent',
      statusDetail: 'glossary.with_your_leader',
      mark: { icon: 'waiting', words: 'gallery.short', tone: 'waiting' },
      testID: 'record',
    } as const;
    const said = 'R. Sudha, Sample, K7FM-0001, Sent, With your leader, A short line';
    const { rerender } = await renderIn({}, <RecordSummary {...record} onPress={nothing} />);
    expect(screen.getByRole('button', { name: said })).toBe(screen.getByTestId('record'));
    await rerender(<RecordSummary {...record} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByTestId('record')).toHaveAccessibleName(said);
  });

  it('an answer that can only be read is one line for a screen reader, and no button', async () => {
    await renderIn({}, <ReviewRow question="gallery.name" answer={{ text: 'x' }} testID="row" />);
    expect(screen.getByTestId('row')).toHaveAccessibleName('Name, x');
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByText('Change')).toBeNull();
  });

  it('a figure that the server has not given is never shown as 0', async () => {
    await renderIn({}, <Figure value={null} at={null} label="gallery.families_counted" />);
    expect(screen.getByText('No number yet')).toBeOnTheScreen();
    expect(screen.queryByText('0')).toBeNull();
  });

  it('a folded member card is one line that says whether it is complete', async () => {
    const card = (open: boolean) => (
      <MemberCard
        summary={[{ text: 'R. Sudha' }, 'gallery.relation_head', { text: '57' }]}
        open={open}
        complete
        onToggle={nothing}
      >
        <NumberField label="date.age" value="57" onChange={nothing} />
      </MemberCard>
    );
    const { rerender } = await renderIn({}, card(false));
    const head = screen.getByRole('button', { name: 'R. Sudha, Head, 57, complete' });
    expect(head).toBeCollapsed();
    expect(screen.queryByLabelText('Age in years')).toBeNull();
    await rerender(card(true));
    expect(screen.getByLabelText('Age in years')).toBeOnTheScreen();
  });

  it('a member card has its words under its marks at 200 percent, and between them at every size of the app', async () => {
    const words = [{ text: 'Granddaughter' }];
    await renderIn(
      { textSize: 'extraLarge' },
      <MemberCard summary={words} open={false} complete onToggle={nothing}>
        {null}
      </MemberCard>,
    );
    const holdsWords = () => screen.getByText('Granddaughter').parent;
    const head = screen.getByRole('button');
    expect(holdsWords()?.parent).toHaveStyle({ flexDirection: 'row' });
    await act(() => scalePhone(2));
    // The marks take 72 of the 302 points that a phone of 360 has for them.
    expect(holdsWords()).toBe(head);
  });

  it('two records mark a difference in words, in both of them', async () => {
    await renderIn(
      {},
      <RecordComparison
        titles={[{ text: 'one' }, { text: 'two' }]}
        lines={[
          {
            id: 'a',
            question: 'gallery.name',
            answers: [{ text: 'x' }, { text: 'y' }],
            differs: [0, 1],
          },
          {
            id: 'b',
            question: 'glossary.village',
            answers: [{ text: 'z' }, { text: 'z' }],
            differs: [],
          },
        ]}
      />,
    );
    for (const side of ['record-1', 'record-2']) {
      expect(within(screen.getByTestId(side)).getAllByText('Different')).toHaveLength(1);
    }
  });

  it('several records stand one above the other, and a record can be without a line', async () => {
    await renderIn(
      {},
      <RecordComparison
        titles={[{ text: 'one' }, { text: 'two' }, { text: 'three' }]}
        lines={[
          {
            ...{ id: 'a', question: 'gallery.name', differs: [2] },
            answers: [{ text: 'x' }, { text: 'x' }, { text: 'y' }],
          },
          {
            ...{ id: 'b', question: 'glossary.village', differs: [] },
            answers: [null, { text: 'z' }, { text: 'z' }],
          },
        ]}
      />,
    );
    const wordsOf = (record: number) =>
      within(screen.getByTestId(`record-${record}`))
        .getAllByText(/./)
        .map(({ children }) => children[0]);
    expect([1, 2, 3].map(wordsOf)).toEqual([
      ['one', 'Name', 'x'],
      ['two', 'Name', 'x', 'Village', 'z'],
      ['three', 'Name', 'y', 'Different', 'Village', 'z'],
    ]);
  });

  it('initials are whole written letters in every script', () => {
    expect(initialsOf('ಸ್ತ್ರೀ ಕ್ಷ್ಮಾ')).toBe('ಸ್ತ್ರೀ ಕ್ಷ್ಮಾ');
    expect(initialsOf('ಲಕ್ಷ್ಮೀ ದೇವಿ ಅಮ್ಮ')).toBe('ಲ ದೇ');
    expect(initialsOf('  R. Sudha ')).toBe('R S');
    expect(initialsOf('శ్రీనివాస్ क्षमा')).toBe('శ్రీ क्ष');
    expect(initialsOf('')).toBe('');
  });

  it('an area of the map is chosen by a press', async () => {
    const selected = jest.fn();
    await renderIn(
      {},
      <AreaShapes
        name="gallery.map_name"
        areas={[{ id: 'a', path: 'M0 0H9V9Z', mark: { pattern: 'dots', tone: 'brand' } }]}
        width={10}
        height={10}
        onSelect={selected}
      />,
    );
    await fireEvent.press(screen.getByTestId('area-a'));
    expect(selected).toHaveBeenCalledWith('a');
  });
});

describe('screen states', () => {
  const sample = (forced: ShownState | null) => (
    <ForcedStateContext value={forced}>
      <ScreenStates
        state="ready"
        offline={false}
        empty={{ words: 'gallery.sample_empty' }}
        error={{ what: 'gallery.sample_error', onRetry: nothing }}
      >
        <MainButton words="gallery.sample_action" onPress={nothing} />
      </ScreenStates>
    </ForcedStateContext>
  );
  const STATES = ['loading', 'empty', 'error', 'offline', 'too_old'] as const;
  const idOf = (state: ShownState) => `state-${state.replace('_', '-')}`;

  it.each(STATES)('can be made to show %s, and that alone', async (state) => {
    await renderIn({}, sample(state));
    for (const other of STATES) {
      expect(screen.queryAllByTestId(idOf(other))).toHaveLength(other === state ? 1 : 0);
    }
    // Neither the lack of a network nor an old app hides what the member works on.
    const stays = state === 'offline' || state === 'too_old';
    expect(screen.queryAllByText('Add a family')).toHaveLength(stays ? 1 : 0);
  });

  it('shows its own state when nothing forces another', async () => {
    await renderIn({}, sample(null));
    for (const state of STATES) expect(screen.queryByTestId(idOf(state))).toBeNull();
  });

  it('says after 5 seconds that it takes longer', async () => {
    jest.useFakeTimers();
    try {
      await renderIn({}, <LoadingState />);
      expect(screen.queryByText(/longer than usual/)).toBeNull();
      await act(() => jest.advanceTimersByTime(SLOW_AFTER_MS));
      expect(screen.getByText(/longer than usual/)).toBeOnTheScreen();
    } finally {
      jest.useRealTimers();
    }
  });

  it('an error says what was kept safe and has one button', async () => {
    const retried = jest.fn();
    await renderIn({}, <ErrorState what="gallery.sample_error" onRetry={retried} />);
    expect(screen.getByText('Your saved entries are safe on this phone.')).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button'));
    expect(retried).toHaveBeenCalledTimes(1);
  });
});
