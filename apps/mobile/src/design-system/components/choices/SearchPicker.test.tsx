import { act, fireEvent, screen, userEvent, within } from '@testing-library/react-native';
import { FlatList, StyleSheet, type TextStyle } from 'react-native';

import { SECOND_TAP_MS } from '@/design-system/base/second-tap';
import { scale, size, type } from '@/design-system/tokens';
import { choose, renderIn, scalePhone } from '@/dev/render';

import { AppText } from '../../base/AppText';
import { MOST_MOUNTED, SearchPicker, type PickerOption } from './SearchPicker';

const nothing = () => undefined;
const long: readonly PickerOption<string>[] = Array.from({ length: 1000 }, (_, at) => ({
  id: `${at}`,
  words: { text: `Option ${at}` },
}));

// Time goes on between two taps. `second-tap.test.ts` tests two in a hurry.
let now = 0;
beforeEach(async () => {
  await act(() => choose({ language: 'en', theme: 'light', textSize: 'normal' }));
  jest.spyOn(performance, 'now').mockImplementation(() => (now += SECOND_TAP_MS));
});
afterEach(() => jest.restoreAllMocks());

/** The numbers of the options that are mounted now. */
const mounted = (): number[] =>
  screen
    .queryAllByTestId(/^choice-/)
    .map(({ props }) => Number(String(props['testID']).replace('choice-', '')));

/** What the list has put around a row, to be told how high it is. */
function cellOf(at: number) {
  let cell = screen.getByTestId(`choice-${at}`);
  while (cell.props['onLayout'] === undefined && cell.parent !== null) cell = cell.parent;
  return cell;
}

describe('what the list holds', () => {
  // The list mounts more after a while, which a busy machine would stretch or skip.
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  /** A phone's list of this height, whose rows are as low as a row can be. */
  function listOf(height: number) {
    const row = size.choiceRow + size.touchGap;
    const list = screen.getByTestId('picker-list');
    const most = { rows: 0 };
    /** The phone lays out what is mounted, and the list then mounts more, until it has enough. */
    async function settle() {
      for (let before: number[] = []; before.join() !== mounted().join();) {
        before = mounted();
        for (const at of before) {
          // What the list has let go while the others were laid out needs no place any more.
          if (screen.queryByTestId(`choice-${at}`) === null) continue;
          const layout = { x: 0, y: at * row, width: 320, height: row };
          await fireEvent(cellOf(at), 'layout', { nativeEvent: { layout } });
        }
        await act(() => jest.advanceTimersByTimeAsync(60));
        most.rows = Math.max(most.rows, mounted().length);
      }
    }
    async function moveTo(y: number) {
      const contentSize = { width: 320, height: long.length * row };
      const layoutMeasurement = { width: 320, height };
      await fireEvent.scroll(list, {
        nativeEvent: { contentOffset: { x: 0, y }, contentSize, layoutMeasurement },
      });
      await settle();
    }
    async function begin() {
      const layout = { x: 0, y: 0, width: 320, height };
      await fireEvent(list, 'layout', { nativeEvent: { layout } });
      await fireEvent(list, 'contentSizeChange', 320, long.length * row);
      await settle();
    }
    const inSight = (y: number) => {
      const [first, end] = [Math.floor(y / row), Math.ceil((y + height) / row)];
      return Array.from({ length: end - first }, (_, at) => first + at);
    };
    return { begin, moveTo, inSight, most, end: long.length * row - height };
  }

  // Of the small phone with its keyboard open, of a phone, and of a tablet.
  it.each([110, 420, 680, 1100])(
    'is never more than thirty rows of a thousand, and all that is in sight: %i high',
    async (height) => {
      await renderIn(
        {},
        <SearchPicker
          label="glossary.village"
          value={null}
          onChange={nothing}
          onSearch={nothing}
          found={long}
          startOpen
        />,
      );
      const { begin, moveTo, inSight, most, end } = listOf(height);
      await begin();
      expect(mounted()).toEqual(expect.arrayContaining(inSight(0)));
      // By a finger, in one long throw, back again, and to the end.
      for (const y of [30, 300, 700, 24_000, 23_600, 100, end]) {
        await moveTo(y);
        expect(mounted()).toEqual(expect.arrayContaining(inSight(y)));
      }
      expect(most.rows).toBeGreaterThanOrEqual(8);
      expect(most.rows).toBeLessThanOrEqual(MOST_MOUNTED);
    },
  );
});

describe('the picker', () => {
  const searched = jest.fn();
  const pickerWith = (more: Partial<Parameters<typeof SearchPicker<string>>[0]>) => (
    <SearchPicker
      label="glossary.village"
      value={null}
      onChange={nothing}
      onSearch={searched}
      found={long.slice(0, 3)}
      testID="picker"
      {...more}
    />
  );
  beforeEach(() => searched.mockClear());

  it('begins anew each time that it is opened, and shows the top of what each letter finds', async () => {
    const moved = jest.spyOn(FlatList.prototype, 'scrollToOffset');
    await renderIn({}, pickerWith({}));
    expect(searched).not.toHaveBeenCalled();
    await userEvent.press(screen.getByTestId('picker'));
    expect(searched.mock.calls).toEqual([['']]);
    moved.mockClear();
    await fireEvent.changeText(screen.getByTestId('picker-search'), 'opt');
    expect(moved.mock.calls).toEqual([[{ offset: 0, animated: false }]]);
    await userEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(screen.queryByTestId('picker-search')).toBeNull();

    await userEvent.press(screen.getByTestId('picker'));
    expect(screen.getByTestId('picker-search')).toHaveProp('value', '');
    expect(searched.mock.calls).toEqual([[''], ['opt'], ['']]);
  });

  it('asks for its list where it stands open from the beginning', async () => {
    await renderIn({}, pickerWith({ startOpen: true }));
    expect(searched.mock.calls).toEqual([['']]);
  });

  it('shows and reads what tells two options of one name apart', async () => {
    const found = ['Mysuru', 'Mandya'].map((taluk) => ({
      id: taluk,
      words: { text: 'Hosahalli' },
      detail: { text: `${taluk} taluk` },
    }));
    await renderIn({}, pickerWith({ startOpen: true, found }));
    expect(screen.getByRole('radio', { name: 'Hosahalli, Mandya taluk' })).toBeOnTheScreen();
    expect(within(screen.getByTestId('choice-Mysuru')).getByText('Mysuru taluk')).toBeOnTheScreen();
  });

  it('writes a place as large as a label at 200 percent, where a long name would break on the smallest phone', async () => {
    const taluk = {
      id: 'taluk',
      words: { text: 'Heggadadevanakote' },
      detail: { text: 'Taluk in Mysuru' },
    };
    await renderIn(
      { textSize: 'extraLarge' },
      pickerWith({ startOpen: true, found: [taluk], value: taluk }),
    );
    /** In the field that says what is chosen, and in the list. */
    const sizes = () =>
      screen
        .getAllByText('Heggadadevanakote')
        .map(({ props }) => (StyleSheet.flatten(props['style']) as TextStyle).fontSize);
    const largest = type.question.size * scale.extraLarge;
    expect(sizes()).toEqual([largest, largest]);
    await act(() => scalePhone(2));
    expect(sizes()).toEqual([type.label.size * 2, type.label.size * 2]);
  });

  it('says under the list what to do for one that is not in it, also when it is empty', async () => {
    const { rerender } = await renderIn({}, pickerWith({ startOpen: true, below: 'common.help' }));
    expect(screen.getByTestId('picker-below')).toBeOnTheScreen();
    await rerender(pickerWith({ startOpen: true, below: 'common.help', found: [] }));
    expect(screen.getByTestId('picker-below')).toBeOnTheScreen();
    expect(screen.getByText('Nothing found. Try fewer letters.')).toBeOnTheScreen();
  });

  it('shows nothing of a list that is not read yet, but what stands for it', async () => {
    const instead = <AppText words={{ text: 'It comes.' }} />;
    await renderIn(
      {},
      pickerWith({ startOpen: true, recent: long.slice(0, 1), below: 'common.help', instead }),
    );
    expect(screen.getByText('It comes.')).toBeOnTheScreen();
    expect(mounted()).toEqual([]);
    expect(screen.queryByTestId('picker-below')).toBeNull();
    expect(screen.queryByTestId('picker-nothing')).toBeNull();
  });
});
