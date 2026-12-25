import { StyleSheet, View } from 'react-native';

import { useFormat, useSpoken } from '@/i18n';

import { AppPressable } from '../../base/AppPressable';
import { AppText } from '../../base/AppText';
import { Icon } from '../../base/Icon';
import { ANYWHERE, onceForTwo } from '../../base/second-tap';
import { useAppearance } from '../../theme/appearance';
import { shape, size, space } from '../../tokens';
import { STATUS, type Status } from '../feedback/StatusPill';

export interface StateChipsProps {
  /** How many there are of each. They stand in the order of these. */
  readonly counts: Readonly<Record<Status, number>>;
  /** The one that the list is narrowed to, or null while all of them are shown. */
  readonly chosen: Status | null;
  /** Of the chosen one it is null: tapped again, it shows all. */
  readonly onChoose: (status: Status | null) => void;
  readonly testID?: string;
}

const ORDER = Object.keys(STATUS) as readonly Status[];

/** The four states of a household, each with its icon, its word and its number. */
export function StateChips({ counts, chosen, onChoose, testID }: StateChipsProps) {
  const { color, stacks } = useAppearance();
  const format = useFormat();
  const spoken = useSpoken();
  return (
    <View
      collapsable={false}
      testID={testID}
      style={[styles.chips, stacks ? styles.stacked : styles.sideBySide]}
    >
      {ORDER.map((status) => {
        const { icon, words, tone } = STATUS[status];
        const isChosen = status === chosen;
        const count = { text: format.number(counts[status]) };
        const front = isChosen ? 'background' : 'text';
        return (
          <AppPressable
            key={status}
            name={spoken(words, count)}
            state={{ selected: isChosen }}
            onPress={onceForTwo(() => onChoose(isChosen ? null : status), ANYWHERE)}
            pressedGround={isChosen ? 'text' : 'surface'}
            testID={`chip-${status}`}
            style={[
              styles.chip,
              isChosen
                ? { backgroundColor: color.brand, borderColor: color.brand }
                : { backgroundColor: color.background, borderColor: color.border },
            ]}
          >
            <View style={styles.inside}>
              <Icon name={icon} tone={isChosen ? 'background' : tone} />
              <View style={styles.words}>
                <AppText words={words} tone={front} />
                <AppText words={count} role="labelStrong" tone={front} />
              </View>
              {/* Not by the colour alone: a tap takes it off again. */}
              {isChosen ? <Icon name="close" tone="background" /> : null}
            </View>
          </AppPressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { gap: size.touchGap },
  sideBySide: { flexDirection: 'row', flexWrap: 'wrap' },
  // "On this phone" in Kannada needs the whole width at 200 percent.
  stacked: { alignItems: 'stretch' },
  chip: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderWidth: shape.border,
    borderRadius: shape.radius,
  },
  inside: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  // At 200 percent the longest word fills a small phone. The number goes under it then.
  words: { flexShrink: 1, flexDirection: 'row', flexWrap: 'wrap', columnGap: space.sm },
});
