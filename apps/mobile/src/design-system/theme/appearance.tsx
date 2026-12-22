import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Appearance, useColorScheme, useWindowDimensions } from 'react-native';

import { usePreference, type Preferences } from '@/storage/device-prefs';

import { colors, motion, scale, type Palette, type ThemeName } from '../tokens';

export interface AppearanceValue {
  readonly theme: ThemeName;
  readonly color: Palette;
  /** What a text size is multiplied by, in the page and in the tab and top bars. */
  readonly textScale: { readonly page: number; readonly bar: number };
  /** Above the largest in-app size: what stands side by side does not fit a 320-wide phone. */
  readonly stacks: boolean;
  /** The length of a movement: 0 when the phone asks for none. */
  readonly motionMs: number;
}

/** The in-app choice times the phone's own scale; never under 1, because no text is under 16. */
export function totalScale(
  textSize: Preferences['textSize'],
  phoneScale: number,
  cap: number,
): number {
  return Math.min(Math.max(scale[textSize] * phoneScale, scale.normal), cap);
}

export function resolveTheme(
  choice: Preferences['theme'],
  phone: string | null | undefined,
): ThemeName {
  if (choice !== 'phone') return choice;
  return phone === 'dark' ? 'dark' : 'light';
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let mounted = true;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    AccessibilityInfo.isReduceMotionEnabled().then(
      (asked) => mounted && setReduced(asked),
      () => undefined,
    );
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);
  return reduced;
}

const AppearanceContext = createContext<AppearanceValue | null>(null);

/** Theme, text size and motion for everything below it. */
export function AppearanceProvider({ children }: { children: ReactNode }) {
  const choice = usePreference('theme');
  const textSize = usePreference('textSize');
  const phoneTheme = useColorScheme();
  const { fontScale } = useWindowDimensions();
  const reduced = useReducedMotion();
  const theme = resolveTheme(choice, phoneTheme);

  // The phone's own pieces, such as the keyboard, follow the member's choice too.
  useEffect(() => {
    Appearance.setColorScheme(choice === 'phone' ? 'unspecified' : choice);
  }, [choice]);
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors[theme].background).catch(() => undefined);
  }, [theme]);

  const value = useMemo<AppearanceValue>(() => {
    const page = totalScale(textSize, fontScale, scale.maxTotal);
    return {
      theme,
      color: colors[theme],
      textScale: {
        page,
        bar: totalScale(textSize, fontScale, scale.maxBars),
      },
      stacks: page > scale.extraLarge,
      motionMs: reduced ? 0 : motion.ms,
    };
  }, [theme, textSize, fontScale, reduced]);
  return (
    <AppearanceContext value={value}>
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
      {children}
    </AppearanceContext>
  );
}

export function useAppearance(): AppearanceValue {
  const value = useContext(AppearanceContext);
  if (value === null) throw new Error('A component stands outside AppearanceProvider.');
  return value;
}
