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
}

/**
 * The label stands above and stays in sight; "required" is said in words; what is wrong stands
 * beside the question with an icon, and is read aloud when it appears.
 */
export function Question({
  label,
  required = false,
  hint,
  error,
  children,
}: QuestionProps & { children: ReactNode }) {
  return (
    <View style={styles.question}>
      <View>
        <AppText words={label} role="question" />
        {required ? <AppText words="glossary.required" tone="textSecondary" /> : null}
        {hint === undefined ? null : <AppText words={hint} tone="textSecondary" />}
      </View>
      {children}
      {error === undefined ? null : (
        <View style={styles.error}>
          <Icon name="error" tone="error" />
          <AppText words={error} tone="error" live="assertive" testID="question-error" />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  question: { gap: space.sm },
  error: { flexDirection: 'row', gap: space.sm },
});
