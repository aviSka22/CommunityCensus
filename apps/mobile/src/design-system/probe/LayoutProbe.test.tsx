import { act, fireEvent, screen } from '@testing-library/react-native';

import { choose, renderIn } from '@/dev/render';

import { AppText } from '../base/AppText';

import { LayoutProbe } from './LayoutProbe';

let mockCut: string | null = null;

// Nothing has laid the page out here, so there are no boxes to read. `probe.test.ts` tests them.
jest.mock('./boxes', () => ({
  ...jest.requireActual<object>('./boxes'),
  isAstray: () => false,
  clippedBy: () => mockCut,
  isSmall: () => false,
}));

describe('the line of counts', () => {
  const lines = (...texts: string[]) => ({
    nativeEvent: { lines: texts.map((text) => ({ text, x: 0, y: 0, width: 0, height: 0 })) },
  });

  const log = jest.fn();
  beforeEach(() => {
    mockCut = null;
    log.mockClear();
    jest.useFakeTimers();
    jest.spyOn(console, 'info').mockImplementation(log);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('appears once the page stands still, and counts anew when it changes', async () => {
    await renderIn(
      { language: 'kn' },
      <LayoutProbe page="planted">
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

  it('says of every cut text where it stands, before the counts and without the text', async () => {
    mockCut = 'needs 100.0x24.0 wide 16.0,16.0,96.0,40.0';
    await renderIn(
      { language: 'en' },
      <LayoutProbe page="planted">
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
});
