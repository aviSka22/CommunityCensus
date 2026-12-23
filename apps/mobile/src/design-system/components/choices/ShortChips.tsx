import { StyleSheet, View } from 'react-native';

import { AppPressable } from '../../base/AppPressable';
import { AppText } from '../../base/AppText';
import { Icon } from '../../base/Icon';
import { Question } from '../../base/Question';
import { ANYWHERE, onceForTwo } from '../../base/second-tap';
import { useAppearance } from '../../theme/appearance';
import { shape, size, space } from '../../tokens';
import type { ChoiceRowsProps } from './ChoiceRow';

/** One answer out of two or three short ones. The chosen chip is filled and has a tick. */
export function ShortChips<Id extends string>({
  options,
  value,
  onChange,
  testID,
  ...question
}: ChoiceRowsProps<Id>) {
  const { color } = useAppearance();
  return (
    <Question {...question}>
      <View accessibilityRole="radiogroup" collapsable={false} testID={testID} style={styles.chips}>
        {options.map(({ id, words }) => {
          const chosen = id === value;
          return (
            <AppPressable
              key={id}
              name={words}
              role="radio"
              state={{ selected: chosen, checked: chosen }}
              onPress={onceForTwo(() => onChange(id), ANYWHERE)}
              pressedGround={chosen ? 'text' : 'surface'}
              testID={`choice-${id}`}
              style={[
                styles.chip,
                chosen
                  ? { backgroundColor: color.brand, borderColor: color.brand }
                  : { backgroundColor: color.background, borderColor: color.border },
              ]}
            >
              <View style={styles.inside}>
                {chosen ? <Icon name="done" tone="background" /> : null}
                <AppText words={words} role="question" tone={chosen ? 'background' : 'text'} />
              </View>
            </AppPressable>
          );
        })}
      </View>
    </Question>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: size.touchGap },
  chip: {
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderWidth: shape.border,
    borderRadius: shape.radius,
  },
  inside: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
