import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useSpoken, type Words } from '@/i18n';

import { AppPressable } from '../../base/AppPressable';
import { AppText } from '../../base/AppText';
import { Icon } from '../../base/Icon';
import { ANYWHERE, onceForTwo } from '../../base/second-tap';
import type { IconName } from '../../icons/paths';
import { useAppearance } from '../../theme/appearance';
import { shape, size, space } from '../../tokens';

export interface ListRowProps {
  readonly title: Words;
  readonly detail?: Words;
  readonly icon?: IconName;
  /** What says more than an icon could: a member's initials, or an icon in the tone of a status. */
  readonly leading?: ReactNode;
  /** A status pill or a figure, under the words so that they keep the width. */
  readonly extra?: ReactNode;
  readonly onPress: () => void;
  /** Spoken in place of the title and the detail. Needed where `extra` says something. */
  readonly name?: Words;
  readonly testID?: string;
}

export function ListRow({
  title,
  detail,
  icon,
  leading,
  extra,
  onPress,
  name,
  testID,
}: ListRowProps) {
  const { color } = useAppearance();
  const spoken = useSpoken();
  return (
    <AppPressable
      name={name ?? spoken(title, detail)}
      onPress={onceForTwo(onPress, ANYWHERE)}
      testID={testID}
      style={[styles.row, { borderBottomColor: color.border }]}
    >
      <View style={styles.inside}>
        {leading}
        {icon === undefined ? null : <Icon name={icon} tone="textSecondary" />}
        <View style={styles.words}>
          <AppText words={title} />
          {detail === undefined ? null : <AppText words={detail} tone="textSecondary" />}
          {extra}
        </View>
        <Icon name="open" tone="textSecondary" />
      </View>
    </AppPressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: size.choiceRow, borderBottomWidth: shape.border, paddingVertical: space.sm },
  inside: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  words: { flex: 1, alignItems: 'flex-start', gap: space.xs },
});
