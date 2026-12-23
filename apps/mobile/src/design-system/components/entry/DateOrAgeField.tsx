import { StyleSheet, View } from 'react-native';

import { Question, type QuestionProps } from '../../base/Question';
import { space } from '../../tokens';
import { DateField, NO_DATE, type DateParts } from './DateField';
import { NumberField } from './NumberField';

/** Each part as typed; empty when it is not given. */
export interface DateOrAge extends DateParts {
  readonly age: string;
}

export const NO_DATE_OR_AGE: DateOrAge = { age: '', ...NO_DATE };

export interface DateOrAgeFieldProps extends QuestionProps {
  readonly value: DateOrAge;
  readonly onChange: (value: DateOrAge) => void;
  readonly onLeave?: () => void;
  readonly testID?: string;
}

/** Age first, because most families know it. Either of the two is an answer. */
export function DateOrAgeField({
  value,
  onChange,
  onLeave,
  testID,
  ...question
}: DateOrAgeFieldProps) {
  return (
    <Question {...question}>
      <View collapsable={false} testID={testID} style={styles.field}>
        <NumberField
          label="date.age"
          maxLength={3}
          value={value.age}
          onChange={(age) => onChange({ ...value, age })}
          onLeave={onLeave}
          testID="age"
        />
        <DateField
          label="date.birth"
          hint="date.birth_hint"
          value={value}
          onChange={(date) => onChange({ ...value, ...date })}
          onLeave={onLeave}
        />
      </View>
    </Question>
  );
}

const styles = StyleSheet.create({ field: { gap: space.lg } });
