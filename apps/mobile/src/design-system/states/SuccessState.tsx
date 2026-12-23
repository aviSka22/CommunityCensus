import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Words } from '@/i18n';

import { AppText } from '../base/AppText';
import { Icon } from '../base/Icon';
import { space } from '../tokens';

export interface SuccessStateProps {
  readonly words: Words;
  /** Said first of all, each on a line of its own, such as thanks. */
  readonly lines?: readonly Words[];
  /** The household's reference, where there is one. */
  readonly reference?: string;
  readonly detail?: Words;
  /** The next action. */
  readonly action?: ReactNode;
}

export function SuccessState({ words, lines = [], reference, detail, action }: SuccessStateProps) {
  return (
    <View style={styles.success} testID="state-success">
      <Icon name="success" tone="success" />
      <AppText words={words} role="title" align="center" header live="polite" />
      {lines.length === 0 ? null : (
        <View style={styles.lines}>
          {lines.map((line, at) => (
            <AppText key={at} words={line} align="center" />
          ))}
        </View>
      )}
      {reference === undefined ? null : (
        <View accessible style={styles.reference}>
          <AppText words="glossary.reference" tone="textSecondary" align="center" />
          <AppText words={{ text: reference }} role="title" align="center" testID="reference" />
        </View>
      )}
      {detail === undefined ? null : <AppText words={detail} align="center" />}
      {action === undefined ? null : <View style={styles.action}>{action}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  success: { alignItems: 'center', gap: space.lg, paddingVertical: space.xxl },
  lines: { gap: space.xs },
  reference: { gap: space.xs },
  action: { alignSelf: 'stretch', gap: space.sm },
});
