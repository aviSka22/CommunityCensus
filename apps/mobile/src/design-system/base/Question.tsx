import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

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
  return (
    <View style={styles.question}>
      <View>
        <AppText words={label} role="question" />
        {required ? <AppText words="glossary.required" tone="textSecondary" /> : null}
        {hint === undefined ? null : <AppText words={hint} tone="textSecondary" />}
      </View>
      {error === undefined ? null : (
        <View style={styles.error}>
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
