import { act, render } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import * as ReactNative from 'react-native';
import { SafeAreaProvider, type Metrics } from 'react-native-safe-area-context';
import { Path, Svg } from 'react-native-svg';

import { AppearanceProvider } from '@/design-system/theme/appearance';
import type { Language } from '@/i18n';
import { devicePreferences, type Appearance, type Preferences } from '@/storage/device-prefs';
import { preferenceFiles } from '@/storage/device-prefs/files';
import { openPreferences } from '@/storage/device-prefs/store';

// React Native loads a part when it is first used. With nothing cached that takes longer than a
// test may, so the parts that the app is made of are loaded here, where no limit runs.
void [ReactNative.View, ReactNative.Text, ReactNative.TextInput, ReactNative.Pressable];
void [ReactNative.ScrollView, ReactNative.FlatList, ReactNative.KeyboardAvoidingView];
void [ReactNative.Modal, ReactNative.Image, Svg, Path];

export interface Cell extends Appearance {
  readonly language: Language;
  /** The phone's own text scale. */
  readonly phoneScale: number;
}

const LANGUAGES = ['kn', 'en'] as const;
const THEMES = ['light', 'dark'] as const;
const TEXT_SIZES = ['normal', 'large', 'extraLarge'] as const;

/**
 * The 16 cells that every component is tested in, the same as the screenshot matrix: 2 languages,
 * 2 themes and 3 text sizes, and the largest size once more at 200 percent.
 */
export const matrix: readonly Cell[] = LANGUAGES.flatMap((language) =>
  THEMES.flatMap((theme) => [
    ...TEXT_SIZES.map((textSize) => ({ language, theme, textSize, phoneScale: 1 })),
    { language, theme, textSize: 'extraLarge' as const, phoneScale: 2 },
  ]),
);

export function choose(cell: Partial<Preferences>): void {
  for (const [key, value] of Object.entries(cell)) {
    devicePreferences.set(key as keyof Preferences, value);
  }
}

/** The phone's own file of what was chosen. */
export const chosenOnPhone = {
  /** What the next start of the app finds there. */
  read: () => openPreferences(preferenceFiles).all(),
  /** The phone has no space for it, until this is restored. */
  refuse: () =>
    jest.spyOn(preferenceFiles, 'replace').mockImplementation(() => {
      throw new Error('No space is left.');
    }),
};

/** The smallest phone that the app supports, with a status bar and a line for gestures. */
const SMALL_PHONE: Metrics = {
  frame: { x: 0, y: 0, width: 320, height: 568 },
  insets: { top: 24, right: 0, bottom: 16, left: 0 },
};

function App({ children }: { children: ReactNode }) {
  return (
    <SafeAreaProvider initialMetrics={SMALL_PHONE}>
      <AppearanceProvider>{children}</AppearanceProvider>
    </SafeAreaProvider>
  );
}

/** The phone's own text scale. React Native's test setup would report 2. */
export function scalePhone(fontScale: number): void {
  ReactNative.Dimensions.set({ window: { ...SMALL_PHONE.frame, scale: 2, fontScale } });
}

/** After two frames of the phone. By then a page has moved to where it leads, if it moves. */
export async function pageMoved(): Promise<void> {
  await act(
    () =>
      new Promise<void>((moved) => {
        requestAnimationFrame(() => requestAnimationFrame(() => moved()));
      }),
  );
}

/** Draws an element as it stands in the app, in one cell. */
export async function renderIn({ phoneScale = 1, ...cell }: Partial<Cell>, element: ReactElement) {
  await act(() => {
    scalePhone(phoneScale);
    choose(cell);
  });
  return render(element, { wrapper: App });
}
