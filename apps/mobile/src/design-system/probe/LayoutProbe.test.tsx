import { act, fireEvent, screen } from '@testing-library/react-native';

import { choose, renderIn } from '@/dev/render';

import { AppText } from '../base/AppText';

import { LayoutProbe } from './LayoutProbe';

// Nothing has laid the page out here, so there are no boxes to read. `probe.test.ts` tests them.
jest.mock('./boxes', () => ({ isClipped: () => false, isSmall: () => false }));

describe('the line of counts', () => {
  const lines = (...texts: string[]) => ({
    nativeEvent: { lines: texts.map((text) => ({ text, x: 0, y: 0, width: 0, height: 0 })) },
  });

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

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

    await act(() => choose({ language: 'en' }));
    await fireEvent(screen.getByTestId('planted-text'), 'textLayout', lines('Try again'));
    expect(screen.queryByTestId('probe-broken')).toBeNull();
    await act(() => jest.advanceTimersByTime(1000));
    expect(screen.getByTestId('probe-broken')).toHaveTextContent('0');
  });
});
