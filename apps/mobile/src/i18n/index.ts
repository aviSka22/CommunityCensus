import { useMemo } from 'react';

import { devicePreferences, usePreference } from '@/storage/device-prefs';

import { formatterFor, type Formatter } from './format';
import { translate, type Language, type TextKey, type Words } from './translate';

export { MISSING_MARK, markMissingText, translate } from './translate';
export type { Language, TextKey, Words } from './translate';
export { formatterFor, type Formatter } from './format';

/** Each language under its own name, whichever is chosen. */
export const LANGUAGES: readonly { readonly id: Language; readonly words: TextKey }[] = [
  { id: 'kn', words: 'language.kn' },
  { id: 'en', words: 'language.en' },
];

/** The member's choice. It applies at once, with no restart, and is remembered by the phone. */
export function setLanguage(language: Language): void {
  devicePreferences.change({ language, languageChosen: 'yes' });
}

/** False only before the first choice, while Kannada stands in. */
export function useLanguageChosen(): boolean {
  return usePreference('languageChosen') === 'yes';
}

/** For a service. A screen follows the language with `useLanguage`. */
export function currentLanguage(): Language {
  return devicePreferences.all().language;
}

export function useLanguage(): Language {
  return usePreference('language');
}

/** Turns words into the text of the member's language. The same function until it changes. */
export function useSay(): (words: Words) => string {
  const language = useLanguage();
  return useMemo(() => (words: Words) => translate(language, words), [language]);
}

/** Several words said one after the other: the spoken name of a control that shows them all. */
export function useSpoken(): (...parts: readonly (Words | undefined)[]) => Words {
  const say = useSay();
  return (...parts) => ({
    text: parts.flatMap((words) => (words === undefined ? [] : [say(words)])).join(', '),
  });
}

export function useFormat(): Formatter {
  const language = useLanguage();
  return useMemo(() => formatterFor(language), [language]);
}
