import { StyleSheet, View } from 'react-native';

import { useSay, useSpoken, type Words } from '@/i18n';

import { AppPressable } from '../../base/AppPressable';
import { AppText } from '../../base/AppText';
import { Icon } from '../../base/Icon';
import { ANYWHERE, onceForTwo } from '../../base/second-tap';
import { useAppearance } from '../../theme/appearance';
import { shape, space } from '../../tokens';

export interface ReviewRowProps {
  readonly question: Words;
  readonly answer: Words;
  /** Left out where the answer can only be read: that of a household which is saved. */
  readonly onChange?: () => void;
  readonly testID?: string;
}

/** One answer on the Review screen. The whole row opens its question. */
export function ReviewRow({ question, answer, onChange, testID }: ReviewRowProps) {
  const { color } = useAppearance();
  const say = useSay();
  const spoken = useSpoken();
  const line = { borderBottomColor: color.border };
  const words = (
    <>
      <AppText words={question} tone="textSecondary" />
      <AppText words={answer} role="question" />
    </>
  );
  if (onChange === undefined) {
    return (
      <View
        // A screen reader reads the two in one go, as it does where the row can be pressed.
        accessible
        accessibilityLabel={say(spoken(question, answer))}
        testID={testID}
        style={[styles.row, line]}
      >
        {words}
      </View>
    );
  }
  return (
    <AppPressable
      name={spoken(question, answer, 'glossary.change')}
      onPress={onceForTwo(onChange, ANYWHERE)}
      testID={testID}
      style={[styles.row, line]}
    >
      {words}
      <View style={styles.change}>
        <Icon name="edit" tone="brand" />
        <AppText words="glossary.change" role="labelStrong" tone="brand" />
      </View>
    </AppPressable>
  );
}

const styles = StyleSheet.create({
  row: { gap: space.xs, paddingVertical: space.md, borderBottomWidth: shape.border },
  change: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
