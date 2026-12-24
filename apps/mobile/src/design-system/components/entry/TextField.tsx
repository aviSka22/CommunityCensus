import { useContext, useEffect, useState, type Ref } from 'react';
import {
  StyleSheet,
  TextInput,
  type KeyboardTypeOptions,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native';

import { useSay } from '@/i18n';

import { MarksContext, Question, type QuestionProps } from '../../base/Question';
import { useAppearance } from '../../theme/appearance';
import { fontFamily, lineHeight, shape, size, space, type } from '../../tokens';

export interface FieldProps extends QuestionProps {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onEnter?: () => void;
  /** Where a check of the form of the answer runs. */
  readonly onLeave?: () => void;
  readonly testID?: string;
  readonly inputRef?: Ref<TextInputInstance>;
}

interface AnyFieldProps extends FieldProps {
  readonly keyboard?: KeyboardTypeOptions;
  readonly lines?: number;
  readonly maxLength?: number;
  readonly input?: Pick<
    TextInputProps,
    'autoComplete' | 'textContentType' | 'autoCorrect' | 'autoCapitalize' | 'spellCheck'
  >;
}

/** The one text box that every kind of field is made of. */
export function AnyField({
  value,
  onChange,
  onEnter,
  onLeave,
  testID,
  inputRef,
  keyboard = 'default',
  lines = 1,
  maxLength,
  input,
  ...question
}: AnyFieldProps) {
  const { color, theme, textScale } = useAppearance();
  const say = useSay();
  const [active, setActive] = useState(false);
  const marks = useContext(MarksContext);
  // A field that goes while it is written into does not say that it was left.
  useEffect(() => () => marks?.onTyping(false), [marks]);
  const textSize = type.question.size * textScale.page;
  const line = textSize * lineHeight;

  return (
    <Question {...question}>
      <TextInput
        ref={inputRef}
        accessibilityLabel={say(question.label)}
        accessibilityHint={question.error === undefined ? undefined : say(question.error)}
        allowFontScaling={false}
        value={value}
        onChangeText={onChange}
        onFocus={() => {
          setActive(true);
          marks?.onTyping(true);
          onEnter?.();
        }}
        onBlur={() => {
          setActive(false);
          marks?.onTyping(false);
          onLeave?.();
        }}
        keyboardType={keyboard}
        keyboardAppearance={theme}
        multiline={lines > 1}
        maxLength={maxLength}
        cursorColor={color.brand}
        selectionColor={color.brand}
        testID={testID}
        {...input}
        style={[
          styles.box,
          {
            color: color.text,
            backgroundColor: color.background,
            borderColor:
              question.error !== undefined ? color.error : active ? color.brand : color.border,
            fontFamily: fontFamily.regular,
            fontSize: textSize,
            minHeight: Math.max(line * lines + 2 * space.md, size.choiceRow),
          },
          lines > 1 && { lineHeight: line },
        ]}
      />
    </Question>
  );
}

export interface TextFieldProps extends FieldProps {
  /** A name takes any script, and the keyboard never corrects it. */
  readonly kind?: 'name' | 'text';
  readonly maxLength?: number;
}

/** What is typed is kept as it is typed; nothing changes it on the way (that breaks Kannada). */
export function TextField({ kind = 'text', ...field }: TextFieldProps) {
  return (
    <AnyField
      {...field}
      input={
        kind === 'name'
          ? { autoCorrect: false, spellCheck: false, autoCapitalize: 'words', autoComplete: 'off' }
          : undefined
      }
    />
  );
}

/** For a few sentences. It grows with them. */
export function MultiLineField(field: Omit<TextFieldProps, 'kind'>) {
  return <AnyField {...field} lines={3} />;
}

const styles = StyleSheet.create({
  box: {
    paddingHorizontal: space.md,
    paddingVertical: space.md,
    borderWidth: shape.border,
    borderRadius: shape.radius,
    textAlignVertical: 'top',
  },
});
