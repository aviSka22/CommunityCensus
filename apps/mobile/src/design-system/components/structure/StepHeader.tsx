import { StyleSheet, View } from 'react-native';

import type { Words } from '@/i18n';

import { AppText } from '../../base/AppText';
import { space } from '../../tokens';
import { TextButton } from '../actions/buttons';

export interface StepHeaderProps {
  readonly step: number;
  readonly of: number;
  readonly title: Words;
  readonly onHelp?: () => void;
}

export function StepHeader({ step, of, title, onHelp }: StepHeaderProps) {
  return (
    <View style={styles.header}>
      <View style={styles.row}>
        <AppText
          words={{ key: 'step.progress', values: { step: String(step), total: String(of) } }}
          tone="textSecondary"
          testID="step-progress"
        />
        {onHelp === undefined ? null : (
          <TextButton words="common.help" icon="help" onPress={onHelp} testID="step-help" />
        )}
      </View>
      <AppText words={title} role="title" header />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingBottom: space.lg },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space.sm,
  },
});
