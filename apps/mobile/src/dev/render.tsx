import { act, render } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { SafeAreaProvider, type Metrics } from 'react-native-safe-area-context';

import { AppearanceProvider } from '@/design-system/theme/appearance';
import type { Language } from '@/i18n';
import { devicePreferences, type Preferences } from '@/storage/device-prefs';

export interface Cell extends Preferences {
  readonly language: Language;
}

const LANGUAGES = ['kn', 'en'] as const;
const THEMES = ['light', 'dark'] as const;
const TEXT_SIZES = ['normal', 'large', 'extraLarge'] as const;

/** The 12 cells that every component is tested in: 2 languages, 2 themes, 3 text sizes. */
export const matrix: readonly Cell[] = LANGUAGES.flatMap((language) =>
  THEMES.flatMap((theme) => TEXT_SIZES.map((textSize) => ({ language, theme, textSize }))),
);

export function choose(cell: Partial<Preferences>): void {
  for (const [key, value] of Object.entries(cell)) {
    devicePreferences.set(key as keyof Preferences, value);
  }
}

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

/** Draws an element as it stands in the app, in one cell. */
export async function renderIn(cell: Partial<Preferences>, element: ReactElement) {
  await act(() => choose(cell));
  return render(element, { wrapper: App });
}
