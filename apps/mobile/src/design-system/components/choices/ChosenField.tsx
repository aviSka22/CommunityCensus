import { StyleSheet, View } from 'react-native';

import { useSpoken, type Words } from '@/i18n';

import { AppPressable } from '../../base/AppPressable';
import { AppText } from '../../base/AppText';
import { Icon } from '../../base/Icon';
import { ANYWHERE, onceForTwo } from '../../base/second-tap';
import { useAppearance } from '../../theme/appearance';
import { shape, size, space } from '../../tokens';

export interface ChosenFieldProps {
  readonly label: Words;
  /** Nothing before the member chooses. */
  readonly chosen: Words | undefined;
  readonly onPress: () => void;
  readonly testID?: string;
}

/** Says what is chosen, and opens the list that it is chosen from. */
export function ChosenField({ label, chosen, onPress, testID }: ChosenFieldProps) {
  const { color, stacks } = useAppearance();
  const spoken = useSpoken();
  return (
    <AppPressable
      name={spoken(label, chosen)}
      onPress={onceForTwo(onPress, ANYWHERE)}
      testID={testID}
      style={[styles.field, { borderColor: color.border }, stacks && styles.closeField]}
    >
      <View style={[styles.inside, stacks && styles.closeInside]}>
        <View style={styles.words}>
          <AppText
            words={chosen ?? 'picker.choose'}
            role={stacks ? 'label' : 'question'}
            tone={chosen === undefined ? 'textSecondary' : 'text'}
          />
        </View>
        <Icon name="unfold" tone="textSecondary" />
      </View>
    </AppPressable>
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: size.choiceRow,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderWidth: shape.border,
    borderRadius: shape.radius,
  },
  inside: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  // As in a row of the list: at 200 percent the longest Kannada name of a taluk needs the width.
  closeField: { paddingHorizontal: space.sm },
  closeInside: { gap: space.xs },
  words: { flex: 1 },
});
