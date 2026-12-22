import { StyleSheet, View } from 'react-native';

import { useSpoken, type Words } from '@/i18n';

import { AppPressable } from '../../base/AppPressable';
import { AppText } from '../../base/AppText';
import { Icon } from '../../base/Icon';
import { size, space } from '../../tokens';

export interface SwitchRowProps {
  readonly words: Words;
  readonly detail?: Words;
  readonly on: boolean;
  readonly onChange: (on: boolean) => void;
  readonly testID?: string;
}

/** The whole row is the switch, and its state is also said in a word. */
export function SwitchRow({ words, detail, on, onChange, testID }: SwitchRowProps) {
  const spoken = useSpoken();
  const tone = on ? 'brand' : 'textSecondary';
  return (
    <AppPressable
      name={spoken(words, detail)}
      role="switch"
      state={{ checked: on }}
      onPress={() => onChange(!on)}
      testID={testID}
      style={styles.row}
    >
      <View style={styles.inside}>
        <View style={styles.words}>
          <AppText words={words} role="question" />
          {detail === undefined ? null : <AppText words={detail} tone="textSecondary" />}
        </View>
        <View style={styles.state}>
          <Icon name={on ? 'switchOn' : 'switchOff'} tone={tone} />
          <AppText words={on ? 'common.on' : 'common.off'} role="labelStrong" tone={tone} />
        </View>
      </View>
    </AppPressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: size.choiceRow, paddingVertical: space.sm },
  inside: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  words: { flex: 1 },
  state: { alignItems: 'center' },
});
