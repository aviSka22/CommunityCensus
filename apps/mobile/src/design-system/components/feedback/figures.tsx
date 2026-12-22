import { StyleSheet, View } from 'react-native';

import { useFormat, type Words } from '@/i18n';

import { AppText } from '../../base/AppText';
import { space } from '../../tokens';

export interface CounterProps {
  readonly value: number;
  readonly label: Words;
  readonly testID?: string;
}

/** A number of the member's own work, which the phone knows by itself. */
export function Counter({ value, label, testID }: CounterProps) {
  const format = useFormat();
  return (
    <View accessible style={styles.figure} testID={testID}>
      <AppText words={{ text: format.number(value) }} role="title" />
      <AppText words={label} />
    </View>
  );
}

export interface FigureProps {
  /** Null while the server has not given one yet. It is never shown as 0. */
  readonly value: number | null;
  readonly label: Words;
  /** When the server gave it. */
  readonly at: Date | null;
  readonly testID?: string;
}

/** A number that the server counted, always with the time it is from. */
export function Figure({ value, label, at, testID }: FigureProps) {
  const format = useFormat();
  return (
    <View accessible style={styles.figure} testID={testID}>
      <AppText
        words={value === null ? 'figure.none' : { text: format.number(value) }}
        role="title"
      />
      <AppText words={label} />
      {at === null ? null : (
        <AppText
          words={{ key: 'figure.updated', values: { when: format.dateTime(at) } }}
          tone="textSecondary"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ figure: { gap: space.xs } });
