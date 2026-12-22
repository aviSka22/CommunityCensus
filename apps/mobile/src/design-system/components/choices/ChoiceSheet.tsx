import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Question } from '../../base/Question';
import { size } from '../../tokens';
import { BottomSheet } from '../structure/BottomSheet';
import { ChoiceRow, type ChoiceRowsProps } from './ChoiceRow';
import { ChosenField } from './ChosenField';

/** One answer from a list that opens in a sheet, where the rows would take up the page. */
export function ChoiceSheet<Id extends string>({
  options,
  value,
  onChange,
  testID,
  ...question
}: ChoiceRowsProps<Id>) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <Question {...question}>
      <ChosenField
        label={question.label}
        chosen={options.find(({ id }) => id === value)?.words}
        onPress={() => setOpen(true)}
        testID={testID}
      />
      <BottomSheet open={open} title={question.label} onClose={close}>
        <View accessibilityRole="radiogroup" style={styles.rows}>
          {options.map(({ id, words }) => (
            <ChoiceRow
              key={id}
              words={words}
              marked={id === value}
              onPress={() => {
                onChange(id);
                close();
              }}
              testID={`choice-${id}`}
            />
          ))}
        </View>
      </BottomSheet>
    </Question>
  );
}

const styles = StyleSheet.create({ rows: { gap: size.touchGap } });
