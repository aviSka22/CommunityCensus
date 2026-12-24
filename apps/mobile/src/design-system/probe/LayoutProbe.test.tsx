import { act, fireEvent, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { choose, renderIn } from '@/dev/render';

import { AppText } from '../base/AppText';

import { LayoutProbe } from './LayoutProbe';

let mockCut: string | null = null;
let mockBelow = 0;

// Nothing has laid the page out here, so there are no boxes to read. `probe.test.ts` tests them.
jest.mock('./boxes', () => ({
  ...jest.requireActual<object>('./boxes'),
  isAstray: () => false,
  clippedBy: () => mockCut,
  isSmall: () => false,
  pointsBelow: () => mockBelow,
}));

describe('the line of counts', () => {
  const lines = (...texts: string[]) => ({
    nativeEvent: { lines: texts.map((text) => ({ text, x: 0, y: 0, width: 0, height: 0 })) },
  });

  const log = jest.fn();
  beforeEach(() => {
    mockCut = null;
    mockBelow = 0;
    log.mockClear();
    jest.useFakeTimers();
  });
  afterEach(() => jest.useRealTimers());

  it('appears once the page stands still, and counts anew when it changes', async () => {
    await renderIn(
      { language: 'kn' },
      <LayoutProbe page="planted" tell={log}>
        <AppText words="common.try_again" testID="planted-text" />
      </LayoutProbe>,
    );
    await fireEvent(screen.getByTestId('planted-text'), 'textLayout', lines('ಮತ್ತೆ ಪ್ರಯ', 'ತ್ನಿಸಿ'));
    expect(screen.queryByTestId('probe-broken')).toBeNull();
    await act(() => jest.advanceTimersByTime(1000));
    expect(screen.getByTestId('probe-page')).toHaveTextContent('planted');
    expect(screen.getByTestId('probe-broken')).toHaveTextContent('1');
    expect(log).toHaveBeenLastCalledWith('probe planted 0 0 1 0 0');

    await act(() => choose({ language: 'en' }));
    await fireEvent(screen.getByTestId('planted-text'), 'textLayout', lines('Try again'));
    expect(screen.queryByTestId('probe-broken')).toBeNull();
    await act(() => jest.advanceTimersByTime(1000));
    expect(screen.getByTestId('probe-broken')).toHaveTextContent('0');
    // The first words are 16 letters long and stood in lines of 10 and 6.
    expect(log.mock.calls).toEqual([
      ['broken planted 16 10,6'],
      ['probe planted 0 0 1 0 0'],
      ['probe planted 0 0 0 0 0'],
    ]);
  });

  it('takes a name for whole that ends a line at its hyphen, and for broken where it ends anywhere else', async () => {
    await renderIn(
      {},
      <LayoutProbe page="names" tell={log}>
        <AppText words={{ text: 'ಮಲ್ಲಿಗೆಕಟ್ಟೆ-ಮಲ್ಲಿಗೆಪುರ' }} testID="name" />
      </LayoutProbe>,
    );
    const drawn = String(screen.getByTestId('name').children[0]);
    const half = drawn.indexOf('ಮಲ್ಲಿಗೆಪುರ');
    const broken: string[] = [];
    // The second is what a phone made of it that knew of no line end at a hyphen.
    for (const end of [half, half + 1]) {
      const text = lines(drawn.slice(0, end), drawn.slice(end));
      await fireEvent(screen.getByTestId('name'), 'textLayout', text);
      await act(() => jest.advanceTimersByTime(1000));
      broken.push(String(log.mock.calls.at(-1)));
    }
    expect(broken).toEqual(['probe names 0 0 0 0 0', 'probe names 0 0 1 0 0']);
  });

  it('has its place from the start, so that it takes nothing from a page that was measured', async () => {
    await renderIn(
      { language: 'en' },
      <LayoutProbe page="planted" tell={log}>
        <AppText words="common.try_again" />
      </LayoutProbe>,
    );
    /** The page's name and the five counts, as they are drawn. */
    const drawn = () =>
      screen
        .getAllByText(/^(planted|0)$/)
        .map(({ children, props }) => [children, StyleSheet.flatten(props['style'])]);
    const before = drawn();
    expect(screen.queryByTestId('probe-page')).toBeNull();
    await act(() => jest.advanceTimersByTime(1000));
    expect(screen.getByTestId('probe-page')).toHaveTextContent('planted');
    expect(before).toHaveLength(6);
    expect(drawn()).toEqual(before);
  });

  it('says of every cut text where it stands, before the counts and without the text', async () => {
    mockCut = 'needs 100.0x24.0 wide 16.0,16.0,96.0,40.0';
    await renderIn(
      { language: 'en' },
      <LayoutProbe page="planted" tell={log}>
        <AppText words="common.try_again" testID="planted-text" />
      </LayoutProbe>,
    );
    await fireEvent(screen.getByTestId('planted-text'), 'textLayout', lines('Try again'));
    await act(() => jest.advanceTimersByTime(1000));
    expect(log.mock.calls).toEqual([
      ['cut planted needs 100.0x24.0 wide 16.0,16.0,96.0,40.0'],
      ['probe planted 1 0 0 0 0'],
    ]);
  });

  it('says of a page that goes on below its edge how far, before the counts, and counts no fault', async () => {
    mockBelow = 1300;
    await renderIn(
      { language: 'en' },
      <LayoutProbe page="planted" tell={log}>
        <AppText words="common.try_again" testID="planted-text" />
      </LayoutProbe>,
    );
    await act(() => jest.advanceTimersByTime(1000));
    expect(log.mock.calls).toEqual([['below planted 1300'], ['probe planted 0 0 0 0 0']]);
  });

  it('says every 5 seconds of a page that does not come to rest how often it changed', async () => {
    await renderIn(
      { language: 'en' },
      <LayoutProbe page="planted" tell={log}>
        <AppText words="common.try_again" testID="planted-text" />
      </LayoutProbe>,
    );
    log.mockClear();
    const change = async (times: number) => {
      for (let time = 0; time < times; time += 1) {
        await act(() => jest.advanceTimersByTime(250));
        await fireEvent(screen.getByTestId('planted-text'), 'textLayout', lines('Try again'));
      }
    };
    await change(19);
    expect(log).not.toHaveBeenCalled();
    await change(21);
    expect(log.mock.calls).toEqual([['restless planted 20 0 0 0'], ['restless planted 40 0 0 0']]);
    await act(() => jest.advanceTimersByTime(60_000));
    // It has come to rest, and a change after that is no restlessness.
    await change(1);
    expect(log).toHaveBeenLastCalledWith('probe planted 0 0 0 0 0');
    expect(log).toHaveBeenCalledTimes(3);
  });
});
