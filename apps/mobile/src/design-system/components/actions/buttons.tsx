import { StyleSheet, View } from 'react-native';

import type { Words } from '@/i18n';

import { AppPressable } from '../../base/AppPressable';
import { AppText } from '../../base/AppText';
import { Icon } from '../../base/Icon';
import { onceForTwo } from '../../base/second-tap';
import type { IconName } from '../../icons/paths';
import { useAppearance } from '../../theme/appearance';
import { shape, space, type Fill } from '../../tokens';

export interface ButtonProps {
  readonly words: Words;
  readonly onPress: () => void;
  readonly icon?: IconName;
  /** Work is under way: it cannot be pressed again, and it says so. */
  readonly busy?: boolean;
  /** Rare. A form's Next is never disabled: it shows what is missing instead. */
  readonly disabled?: boolean;
  /** Spoken in place of the words, where they alone do not say enough. */
  readonly name?: Words;
  readonly testID?: string;
}

function FilledButton({
  fill,
  words,
  onPress,
  icon,
  busy = false,
  disabled = false,
  name,
  testID,
}: ButtonProps & { fill: Fill }) {
  const { color } = useAppearance();
  const off = busy || disabled;
  const tone = off ? 'textSecondary' : 'background';
  const drawn = busy ? 'waiting' : icon;
  return (
    <AppPressable
      name={name ?? words}
      state={{ busy }}
      disabled={off}
      onPress={onceForTwo(onPress)}
      pressedGround="text"
      testID={testID}
      style={[
        styles.box,
        off
          ? { backgroundColor: color.surface, borderColor: color.border }
          : { backgroundColor: color[fill], borderColor: color[fill] },
      ]}
    >
      <View style={styles.inside}>
        {drawn === undefined ? null : <Icon name={drawn} tone={tone} />}
        <AppText words={words} role="labelStrong" tone={tone} align="center" />
      </View>
    </AppPressable>
  );
}

/** The one main action of a screen, over its full width. */
export function MainButton(props: ButtonProps) {
  return <FilledButton fill="brand" {...props} />;
}

/** For what cannot be taken back or takes something away. */
export function WarningButton(props: ButtonProps) {
  return <FilledButton fill="error" {...props} />;
}

export function SecondaryButton({
  words,
  onPress,
  icon,
  busy = false,
  disabled = false,
  name,
  testID,
}: ButtonProps) {
  const { color } = useAppearance();
  const off = busy || disabled;
  const tone = off ? 'textSecondary' : 'brand';
  const drawn = busy ? 'waiting' : icon;
  return (
    <AppPressable
      name={name ?? words}
      state={{ busy }}
      disabled={off}
      onPress={onceForTwo(onPress)}
      testID={testID}
      style={[
        styles.box,
        { backgroundColor: color.background, borderColor: off ? color.border : color.brand },
      ]}
    >
      <View style={styles.inside}>
        {drawn === undefined ? null : <Icon name={drawn} tone={tone} />}
        <AppText words={words} role="labelStrong" tone={tone} align="center" />
      </View>
    </AppPressable>
  );
}

/** For a small step aside. Never the main action. */
export function TextButton({
  words,
  onPress,
  icon,
  name,
  testID,
}: Omit<ButtonProps, 'busy' | 'disabled'>) {
  return (
    <AppPressable
      name={name ?? words}
      onPress={onceForTwo(onPress)}
      testID={testID}
      style={styles.plain}
    >
      <View style={styles.inside}>
        {icon === undefined ? null : <Icon name={icon} tone="brand" />}
        <AppText words={words} role="labelStrong" tone="brand" />
      </View>
    </AppPressable>
  );
}

const styles = StyleSheet.create({
  box: {
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderWidth: shape.border,
    borderRadius: shape.radius,
  },
  plain: { paddingHorizontal: space.sm, borderRadius: shape.radius },
  inside: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
});
