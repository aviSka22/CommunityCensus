import { StyleSheet, View } from 'react-native';

import { TextButton } from '@/design-system/components/actions/buttons';
import type { TextKey } from '@/i18n';
import { devicePreferences, usePreference, type Preferences } from '@/storage/device-prefs';

const CHOICES: {
  readonly [K in 'language' | 'theme' | 'textSize']: readonly (readonly [
    Preferences[K],
    TextKey,
  ])[];
} = {
  language: [
    ['kn', 'language.kn'],
    ['en', 'language.en'],
  ],
  theme: [
    ['light', 'appearance.light'],
    ['dark', 'appearance.dark'],
    ['phone', 'appearance.phone'],
  ],
  textSize: [
    ['normal', 'appearance.normal'],
    ['large', 'appearance.large'],
    ['extraLarge', 'appearance.extra_large'],
  ],
};

function Turner<K extends keyof typeof CHOICES>({ preference }: { preference: K }) {
  const value = usePreference(preference);
  const choices = CHOICES[preference];
  const at = choices.findIndex(([choice]) => choice === value);
  const shown = choices[at] ?? choices[0];
  const next = choices[(at + 1) % choices.length];
  if (shown === undefined || next === undefined) return null;
  return (
    <TextButton
      words={shown[1]}
      onPress={() => devicePreferences.set(preference, next[0])}
      testID={`turn-${preference}`}
    />
  );
}

/** Three buttons that show the present choice; a press goes to the next one. */
export function AppearanceBar() {
  return (
    <View style={styles.bar}>
      <Turner preference="language" />
      <Turner preference="theme" />
      <Turner preference="textSize" />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end' },
});
