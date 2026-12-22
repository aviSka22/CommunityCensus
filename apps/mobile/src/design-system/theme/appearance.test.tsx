import { act, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet, type TextStyle } from 'react-native';

import { choose, renderIn, scalePhone } from '@/dev/render';

import { AppText } from '../base/AppText';
import { colors, scale, type } from '../tokens';

import { resolveTheme, totalScale, useAppearance } from './appearance';

const styleOf = (text: string): TextStyle =>
  StyleSheet.flatten<TextStyle>(screen.getByText(text).props['style']) ?? {};

describe('text scale', () => {
  it('multiplies the choice by the phone’s scale, up to 2.0 on a page and 1.3 in a bar', () => {
    expect(totalScale('extraLarge', 2, scale.maxTotal)).toBe(2);
    expect(totalScale('extraLarge', 2, scale.maxBars)).toBe(1.3);
    expect(totalScale('large', 1.2, scale.maxTotal)).toBeCloseTo(1.38);
    expect(totalScale('normal', 1.3, scale.maxTotal)).toBe(1.3);
  });

  it('lays side by side what fits, up to the largest in-app size', async () => {
    const Shown = () => <AppText words={{ text: `stacks ${useAppearance().stacks}` }} />;
    await renderIn({ textSize: 'extraLarge' }, <Shown />);
    expect(screen.getByText('stacks false')).toBeOnTheScreen();
    await act(() => scalePhone(1.5));
    expect(screen.getByText('stacks true')).toBeOnTheScreen();
  });

  it('never draws a text smaller than the values file says', () => {
    expect(totalScale('normal', 0.85, scale.maxTotal)).toBe(1);
  });

  it('is what the texts are drawn with', async () => {
    await renderIn(
      { textSize: 'extraLarge', phoneScale: 2 },
      <>
        <AppText words={{ text: 'page' }} role="question" />
        <AppText words={{ text: 'bar' }} role="label" inBar />
      </>,
    );
    expect(styleOf('page').fontSize).toBe(type.question.size * 2);
    expect(styleOf('page').lineHeight).toBe(type.question.size * 2 * 1.5);
    expect(styleOf('bar').fontSize).toBeCloseTo(type.label.size * 1.3);
    // The phone must not multiply once more.
    expect(screen.getByText('page').props['allowFontScaling']).toBe(false);
  });
});

describe('theme', () => {
  it('follows the phone only on "Same as phone"', () => {
    expect(resolveTheme('light', 'dark')).toBe('light');
    expect(resolveTheme('dark', 'light')).toBe('dark');
    expect(resolveTheme('phone', 'dark')).toBe('dark');
    expect(resolveTheme('phone', 'light')).toBe('light');
    expect(resolveTheme('phone', null)).toBe('light');
  });

  it('changes what stands on the screen at once, as language and size do', async () => {
    await renderIn(
      { theme: 'light', language: 'en', textSize: 'normal' },
      <AppText words="common.back" />,
    );
    expect(styleOf('Back')).toMatchObject({ color: colors.light.text, fontSize: 16 });
    await act(() => choose({ theme: 'dark', language: 'kn', textSize: 'large' }));
    expect(styleOf('ಹಿಂದೆ').color).toBe(colors.dark.text);
    expect(styleOf('ಹಿಂದೆ').fontSize).toBeCloseTo(16 * 1.15);
  });
});

describe('movement', () => {
  function Shown() {
    return <AppText words={{ text: `${useAppearance().motionMs}` }} />;
  }

  afterEach(() => jest.restoreAllMocks());

  it('takes 150 milliseconds, and none when the phone asks for less movement', async () => {
    const asks = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const { unmount } = await renderIn({}, <Shown />);
    expect(screen.getByText('150')).toBeOnTheScreen();
    await unmount();

    asks.mockResolvedValue(true);
    await renderIn({}, <Shown />);
    expect(await screen.findByText('0')).toBeOnTheScreen();
  });
});
