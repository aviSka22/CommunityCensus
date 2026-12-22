import { StyleSheet, View } from 'react-native';

import type { Words } from '@/i18n';

import { AppText } from '../../base/AppText';
import { Icon } from '../../base/Icon';
import type { IconName } from '../../icons/paths';
import { space } from '../../tokens';
import { SecondaryButton } from '../actions/buttons';

export interface EmptyStateProps {
  readonly icon?: IconName;
  /** One sentence on what will appear here. */
  readonly words: Words;
  /** The button that fills it. */
  readonly action?: { readonly words: Words; readonly onPress: () => void };
}

export function EmptyState({ icon = 'empty', words, action }: EmptyStateProps) {
  return (
    <View style={styles.empty} testID="state-empty">
      <Icon name={icon} tone="textSecondary" />
      <AppText words={words} align="center" />
      {action === undefined ? null : <SecondaryButton {...action} />}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: space.lg, paddingVertical: space.xxl },
});
