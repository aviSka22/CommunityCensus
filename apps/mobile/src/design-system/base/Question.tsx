import { createContext, useContext, type ReactNode, type RefObject } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';

import type { Words } from '@/i18n';

import { space } from '../tokens';

import { AppText } from './AppText';
import { Icon } from './Icon';

/** What every field and every choice has around it. */
export interface QuestionProps {
  readonly label: Words;
  readonly required?: boolean;
  readonly hint?: Words;
  /** What is wrong and what to do, in words. */
  readonly error?: Words;
  /** The page itself reads the error aloud: of several that appear at once, only the first. */
  readonly errorIsSpoken?: boolean;
}

/** What a question tells the piece of the page that it stands in, which may have to show it. */
export interface Marks {
  /** The line that says what is wrong, while there is one. */
  readonly wrong: RefObject<ViewInstance | null>;
  /** The keyboard writes into the question now, or no longer. */
  readonly onTyping: (isTyping: boolean) => void;
}
export const MarksContext = createContext<Marks | null>(null);

/**
 * The label stands above and stays in sight; "required" is said in words. What is wrong stands
 * under it with an icon, before the answers: a page that moves to the question then shows it,
 * however long its list is. It is read aloud when it appears.
 */
export function Question({
  label,
  required = false,
  hint,
  error,
  errorIsSpoken = false,
  children,
}: QuestionProps & { children: ReactNode }) {
  const marks = useContext(MarksContext);
  return (
    <View style={styles.question}>
      <View>
        <AppText words={label} role="question" />
        {required ? <AppText words="glossary.required" tone="textSecondary" /> : null}
        {hint === undefined ? null : <AppText words={hint} tone="textSecondary" />}
      </View>
      {error === undefined ? null : (
        <View ref={marks?.wrong} style={styles.error}>
          <Icon name="error" tone="error" />
          <AppText
            words={error}
            tone="error"
            live={errorIsSpoken ? undefined : 'assertive'}
            testID="question-error"
          />
        </View>
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  question: { gap: space.sm },
  error: { flexDirection: 'row', gap: space.sm },
});
