import { StyleSheet, View } from 'react-native';

import type { Words } from '@/i18n';

import { Question, type QuestionProps } from '../../base/Question';
import { useAppearance } from '../../theme/appearance';
import { space } from '../../tokens';
import { NumberField } from './NumberField';

/** Each part as typed; empty when it is not given. */
export interface DateOrAge {
  readonly age: string;
  readonly day: string;
  readonly month: string;
  readonly year: string;
}

export const NO_DATE_OR_AGE: DateOrAge = { age: '', day: '', month: '', year: '' };

export interface DateOrAgeFieldProps extends Pick<QuestionProps, 'required' | 'error'> {
  readonly value: DateOrAge;
  readonly onChange: (value: DateOrAge) => void;
  readonly onLeave?: () => void;
}

const PARTS = [
  { part: 'day', label: 'date.day', maxLength: 2 },
  { part: 'month', label: 'date.month', maxLength: 2 },
  { part: 'year', label: 'date.year', maxLength: 4 },
] as const satisfies readonly { part: keyof DateOrAge; label: Words; maxLength: number }[];

/**
 * Age first, because most families know it. The date of birth is asked below it and may stay
 * empty. The phone's own date picker is not used: it follows the phone's language.
 */
export function DateOrAgeField({ value, onChange, onLeave, required, error }: DateOrAgeFieldProps) {
  const { stacks } = useAppearance();
  return (
    <View style={styles.field}>
      <NumberField
        label="date.age"
        required={required}
        error={error}
        maxLength={3}
        value={value.age}
        onChange={(age) => onChange({ ...value, age })}
        onLeave={onLeave}
        testID="age"
      />
      <Question label="date.birth" hint="date.birth_hint">
        <View style={styles.parts}>
          {PARTS.map(({ part, label, maxLength }) => (
            <View key={part} style={[styles.part, stacks ? styles.twoInARow : styles.threeInARow]}>
              <NumberField
                label={label}
                maxLength={maxLength}
                value={value[part]}
                onChange={(typed) => onChange({ ...value, [part]: typed })}
                onLeave={onLeave}
                testID={part}
              />
            </View>
          ))}
        </View>
      </Question>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.lg },
  parts: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  part: { flexGrow: 1 },
  threeInARow: { flexBasis: '30%' },
  twoInARow: { flexBasis: '45%' },
});
