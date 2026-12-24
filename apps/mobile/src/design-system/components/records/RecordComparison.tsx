import { StyleSheet, View } from 'react-native';

import type { Words } from '@/i18n';

import { AppText } from '../../base/AppText';
import { Icon } from '../../base/Icon';
import { space } from '../../tokens';
import { Card } from '../structure/Card';

export interface ComparedLine {
  readonly id: string;
  readonly question: Words;
  /** One for each record. Null where a record has no such line. */
  readonly answers: readonly (Words | null)[];
  /** The records in which the answer is marked as another one, by their numbers from 0. */
  readonly differs: readonly number[];
}

export interface RecordComparisonProps {
  /** One for each record. */
  readonly titles: readonly Words[];
  readonly lines: readonly ComparedLine[];
}

/**
 * Records one above the other. Side by side, two columns of Kannada do not fit a small phone. A
 * difference has an icon and a word: in both of two records, and of several in those that differ
 * from the first.
 */
export function RecordComparison({ titles, lines }: RecordComparisonProps) {
  return (
    <View style={styles.records}>
      {titles.map((title, record) => (
        <Card key={record} testID={`record-${record + 1}`}>
          <AppText words={title} role="heading" header />
          {lines.map(({ id, question, answers, differs }) => {
            const answer = answers[record] ?? null;
            return answer === null ? null : (
              <View key={id} accessible style={styles.line}>
                <AppText words={question} tone="textSecondary" />
                <AppText words={answer} role="question" />
                {differs.includes(record) ? (
                  <View style={styles.mark}>
                    <Icon name="different" tone="waiting" />
                    <AppText words="record.different" role="labelStrong" tone="waiting" />
                  </View>
                ) : null}
              </View>
            );
          })}
        </Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  records: { gap: space.lg },
  line: { gap: space.xs, paddingTop: space.sm },
  mark: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
