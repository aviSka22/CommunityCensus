import { StyleSheet, View } from 'react-native';

import { useSpoken, type Words } from '@/i18n';

import { AppPressable } from '../../base/AppPressable';
import { AppText } from '../../base/AppText';
import { Icon } from '../../base/Icon';
import { Question, type QuestionProps } from '../../base/Question';
import { ANYWHERE, onceForTwo, unlessSecond } from '../../base/second-tap';
import type { IconName } from '../../icons/paths';
import { useAppearance } from '../../theme/appearance';
import { shape, size, space } from '../../tokens';

export interface Option<Id extends string> {
  readonly id: Id;
  readonly words: Words;
}

interface MarkedRowProps {
  readonly words: Words;
  readonly detail?: Words;
  readonly marked: boolean;
  readonly onPress: () => void;
  readonly testID?: string;
}

/** A large row with a mark in front: the shape that both one answer and several answers share. */
function MarkedRow({
  words,
  detail,
  marked,
  onPress,
  testID,
  role,
  marks,
}: MarkedRowProps & { role: 'radio' | 'checkbox'; marks: { on: IconName; off: IconName } }) {
  const { color, stacks } = useAppearance();
  const spoken = useSpoken();
  return (
    <AppPressable
      name={spoken(words, detail)}
      role={role}
      state={role === 'radio' ? { selected: marked, checked: marked } : { checked: marked }}
      onPress={onPress}
      testID={testID}
      style={[
        styles.row,
        { backgroundColor: color.background, borderColor: marked ? color.brand : color.border },
        (stacks || detail !== undefined) && styles.closeRow,
      ]}
    >
      <View style={[styles.inside, stacks && styles.closeInside]}>
        <Icon name={marked ? marks.on : marks.off} tone={marked ? 'brand' : 'textSecondary'} />
        <View style={styles.words}>
          {/* A place: at 200 percent its longest Kannada name just fits the smallest phone so. */}
          <AppText words={words} role={stacks && detail !== undefined ? 'label' : 'question'} />
          {detail === undefined ? null : <AppText words={detail} tone="textSecondary" />}
        </View>
      </View>
    </AppPressable>
  );
}

/** One answer of a question that takes one. The page then moves on to the next question. */
export function ChoiceRow({ onPress, ...props }: MarkedRowProps) {
  return (
    <MarkedRow
      role="radio"
      marks={{ on: 'radioOn', off: 'radioOff' }}
      onPress={onceForTwo(onPress, ANYWHERE)}
      {...props}
    />
  );
}

/** One answer of a question that takes several. */
export function TickRow({ onPress, ...props }: MarkedRowProps) {
  return (
    <MarkedRow
      role="checkbox"
      marks={{ on: 'tickOn', off: 'tickOff' }}
      onPress={unlessSecond(onPress)}
      {...props}
    />
  );
}

export interface ChoiceRowsProps<Id extends string> extends QuestionProps {
  readonly options: readonly Option<Id>[];
  /** Null until the member chooses. A preset is an ordinary value (PA-39). */
  readonly value: Id | null;
  readonly onChange: (id: Id) => void;
  /** Of the group: two questions on a page can have the same answers. */
  readonly testID?: string;
}

export function ChoiceRows<Id extends string>({
  options,
  value,
  onChange,
  testID,
  ...question
}: ChoiceRowsProps<Id>) {
  return (
    <Question {...question}>
      {/* Without `collapsable` the rows stand beside this group on Android, and not in it. */}
      <View accessibilityRole="radiogroup" collapsable={false} testID={testID} style={styles.rows}>
        {options.map(({ id, words }) => (
          <ChoiceRow
            key={id}
            words={words}
            marked={id === value}
            onPress={() => onChange(id)}
            testID={`choice-${id}`}
          />
        ))}
      </View>
    </Question>
  );
}

export interface TickRowsProps<Id extends string> extends QuestionProps {
  readonly options: readonly Option<Id>[];
  readonly value: readonly Id[];
  readonly onChange: (ids: readonly Id[]) => void;
  readonly testID?: string;
}

export function TickRows<Id extends string>({
  options,
  value,
  onChange,
  testID,
  ...question
}: TickRowsProps<Id>) {
  return (
    <Question {...question}>
      <View collapsable={false} testID={testID} style={styles.rows}>
        {options.map(({ id, words }) => {
          const marked = value.includes(id);
          return (
            <TickRow
              key={id}
              words={words}
              marked={marked}
              onPress={() => onChange(marked ? value.filter((one) => one !== id) : [...value, id])}
              testID={`choice-${id}`}
            />
          );
        })}
      </View>
    </Question>
  );
}

const styles = StyleSheet.create({
  rows: { gap: size.touchGap },
  row: {
    minHeight: size.choiceRow,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderWidth: shape.border,
    borderRadius: shape.radius,
  },
  inside: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  // The largest text needs the width, and so do the names of places, which are longer than any
  // other word of the app: a word that does not fit on a line is broken.
  closeRow: { paddingHorizontal: space.sm },
  closeInside: { gap: space.xs },
  words: { flex: 1 },
});
