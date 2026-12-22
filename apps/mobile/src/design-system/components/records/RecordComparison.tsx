import { StyleSheet, View } from 'react-native';

import type { Words } from '@/i18n';

import { AppText } from '../../base/AppText';
import { Icon } from '../../base/Icon';
import { space } from '../../tokens';
import { Card } from '../structure/Card';

export interface ComparedLine {
  readonly id: string;
  readonly question: Words;
  readonly answers: readonly [Words, Words];
  readonly same: boolean;
}

export interface RecordComparisonProps {
  readonly titles: readonly [Words, Words];
  readonly lines: readonly ComparedLine[];
}

/**
 * Two records one above the other. Side by side, two columns of Kannada do not fit a small phone.
 * A difference has an icon and a word in both records.
 */
export function RecordComparison({ titles, lines }: RecordComparisonProps) {
  return (
    <View style={styles.both}>
      {titles.map((title, side) => (
        <Card key={side} testID={`record-${side + 1}`}>
          <AppText words={title} role="heading" header />
          {lines.map(({ id, question, answers, same }) => (
            <View key={id} accessible style={styles.line}>
              <AppText words={question} tone="textSecondary" />
              <AppText words={answers[side] as Words} role="question" />
              {same ? null : (
                <View style={styles.mark}>
                  <Icon name="different" tone="waiting" />
                  <AppText words="record.different" role="labelStrong" tone="waiting" />
                </View>
              )}
            </View>
          ))}
        </Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  both: { gap: space.lg },
  line: { gap: space.xs, paddingTop: space.sm },
  mark: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
