import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Words } from '@/i18n';

import { Question, type QuestionProps } from '../../base/Question';
import { useAppearance } from '../../theme/appearance';
import { layout, space } from '../../tokens';
import { NumberField } from './NumberField';

/** Each part as typed; empty when it is not given. */
export interface DateParts {
  readonly day: string;
  readonly month: string;
  readonly year: string;
}

export const NO_DATE: DateParts = { day: '', month: '', year: '' };

export interface DateFieldProps extends QuestionProps {
  readonly value: DateParts;
  readonly onChange: (value: DateParts) => void;
  /** All three boxes were left. The way from one to the next is not told. */
  readonly onLeave?: () => void;
  readonly testID?: string;
}

const PARTS = [
  { part: 'day', label: 'date.day', maxLength: 2 },
  { part: 'month', label: 'date.month', maxLength: 2 },
  { part: 'year', label: 'date.year', maxLength: 4 },
] as const satisfies readonly { part: keyof DateParts; label: Words; maxLength: number }[];

/** The next box says that it was entered within this time after the last one was left. */
export const NEXT_BOX_MS = 100;

/** Three boxes. The phone's own date picker is not used: it follows the phone's language. */
export function DateField({ value, onChange, onLeave, testID, ...question }: DateFieldProps) {
  const { stacks } = useAppearance();
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  const stay = () => clearTimeout(leaving.current);
  useEffect(() => stay, []);

  return (
    <Question {...question}>
      <View collapsable={false} testID={testID} style={styles.parts}>
        {PARTS.map(({ part, label, maxLength }) => (
          <View key={part} style={[styles.part, stacks ? styles.twoInARow : styles.threeInARow]}>
            <NumberField
              label={label}
              maxLength={maxLength}
              value={value[part]}
              onChange={(typed) => onChange({ ...value, [part]: typed })}
              onEnter={stay}
              onLeave={() => {
                leaving.current = setTimeout(() => onLeave?.(), NEXT_BOX_MS);
              }}
              testID={part}
            />
          </View>
        ))}
      </View>
    </Question>
  );
}

const styles = StyleSheet.create({
  // A second row stands as far below the first as one question below another. Nearer, its label
  // would belong to the box above it.
  parts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: space.sm,
    rowGap: layout.questionGap,
  },
  part: { flexGrow: 1 },
  threeInARow: { flexBasis: '30%' },
  twoInARow: { flexBasis: '45%' },
});
