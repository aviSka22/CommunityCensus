import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/design-system/base/AppText';
import { LayoutProbe } from '@/design-system/probe/LayoutProbe';
import {
  ForcedStateContext,
  SHOWN_STATES,
  type ShownState,
} from '@/design-system/states/forced-state';
import { devicePreferences, usePreference, type Appearance } from '@/storage/device-prefs';

import { tellDriver } from '../to-driver';

import { SCREENS } from './screens';

/** The parts of a page's address. All of them are always given. */
export interface Capture extends Appearance {
  readonly screen: string;
  readonly state: ShownState;
  readonly fixture: string;
}

const isState = (value: string | undefined): value is ShownState =>
  SHOWN_STATES.some((state) => state === value);

/** Null for an address that names no such screen, state or choice. */
export function readCapture(params: Readonly<Record<string, string | undefined>>): Capture | null {
  const { screen, state, fixture = 'default', language, theme, textSize } = params;
  const known =
    screen !== undefined &&
    Object.hasOwn(SCREENS, screen) &&
    isState(state) &&
    (language === 'kn' || language === 'en') &&
    (theme === 'light' || theme === 'dark' || theme === 'phone') &&
    (textSize === 'normal' || textSize === 'large' || textSize === 'extraLarge');
  return known ? { screen, state, fixture, language, theme, textSize } : null;
}

/** The name of one page in one cell. The harness waits for it, and names the picture by it. */
export const captureName = (capture: Capture, phoneScale: number) =>
  [
    capture.screen,
    capture.state,
    capture.fixture,
    capture.language,
    capture.theme,
    capture.textSize,
    `${Math.round(phoneScale * 100)}`,
  ].join('.');

/** Opens a screen in a state with a fixture, in a language, a theme and a text size (PA-52). */
export function CaptureScreen({ capture }: { capture: Capture }) {
  const { language, theme, textSize } = capture;
  useEffect(() => {
    devicePreferences.set('language', language);
    devicePreferences.set('theme', theme);
    devicePreferences.set('textSize', textSize);
  }, [language, theme, textSize]);

  // What stands now, not what was asked: a choice that did not take shows in the name.
  const shown: Capture = {
    ...capture,
    language: usePreference('language'),
    theme: usePreference('theme'),
    textSize: usePreference('textSize'),
  };
  const { fontScale } = useWindowDimensions();
  const Screen = SCREENS[capture.screen];
  if (Screen === undefined) return null;
  return (
    <LayoutProbe page={captureName(shown, fontScale)} tell={tellDriver}>
      <ForcedStateContext value={capture.state}>
        <Screen
          key={`${capture.screen}.${capture.state}.${capture.fixture}`}
          fixture={capture.fixture}
        />
      </ForcedStateContext>
    </LayoutProbe>
  );
}

export function NoSuchCapture() {
  return (
    <View style={styles.page}>
      <AppText words={{ text: '?' }} testID="no-such-capture" />
    </View>
  );
}

const styles = StyleSheet.create({ page: { flex: 1, justifyContent: 'center' } });
