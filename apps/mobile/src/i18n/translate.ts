import { createInstance } from 'i18next';

import en from './en.json';
import { formatNumber } from './format/number';
import glossary from './glossary.json';
import kn from './kn.json';
import { pluralForm } from './plural';

export type Language = 'kn' | 'en';

type GlossaryKey = `glossary.${keyof typeof glossary}`;
type WithoutPlural<K> = K extends `${infer Base}_one` | `${infer Base}_other` ? Base : K;

/** Every key that can be shown. A key that is in no file does not pass the type check. */
export type TextKey = WithoutPlural<keyof typeof en> | GlossaryKey;

/**
 * What a component shows: a key; a key with the values of its placeholders; or text that is
 * already the member's own or already formatted, such as a name or a date.
 */
export type Words =
  | TextKey
  | {
      readonly key: TextKey;
      /** What fills a placeholder can be words of its own, such as a length of time. */
      readonly values?: Readonly<Record<string, string | Exclude<Words, string>>>;
      /** Chooses the plural form, and fills {{count}}. */
      readonly count?: number;
    }
  | { readonly text: string };

/** The fixed terms have one home, glossary.json, and are keys like all others. */
function resourcesOf(language: Language): Record<string, string> {
  const terms = Object.entries(glossary).map(([id, term]) => [`glossary.${id}`, term[language]]);
  return { ...(language === 'kn' ? kn : en), ...Object.fromEntries(terms) };
}

/** Shown before an English text that stands in for a missing Kannada one, in test builds only. */
export const MISSING_MARK = '⚑ ';

export interface Translator {
  (language: Language, words: Words): string;
  /** The keys that had no text in the language asked for, in the order they were met. */
  readonly missing: ReadonlySet<string>;
}

export function createTranslator(
  resources: Readonly<Record<Language, Readonly<Record<string, string>>>>,
  options: { readonly markMissing: () => boolean },
): Translator {
  const missing = new Set<string>();
  const i18n = createInstance({
    initAsync: false,
    resources: { en: { translation: resources.en }, kn: { translation: resources.kn } },
    fallbackLng: 'en',
    returnEmptyString: false,
    keySeparator: false,
    nsSeparator: false,
    interpolation: { escapeValue: false },
    // The key itself never reaches a screen, not even one that no file knows.
    parseMissingKeyHandler: () => '?',
  });
  void i18n.init();

  const translate = (language: Language, words: Words): string => {
    if (typeof words === 'object' && 'text' in words) return words.text;
    const { key, values: given, count } = typeof words === 'string' ? { key: words } : words;
    const values = Object.fromEntries(
      Object.entries(given ?? {}).map(([name, value]) => [
        name,
        typeof value === 'string' ? value : translate(language, value),
      ]),
    );
    const form = (spoken: Language) =>
      count === undefined ? key : `${key}_${pluralForm[spoken](count)}`;
    const filled = count === undefined ? { ...values } : { ...values, count: formatNumber(count) };
    if ((resources[language][form(language)] ?? '') !== '') {
      return i18n.t(form(language), { ...filled, lng: language });
    }
    missing.add(form(language));
    const english = i18n.t(form('en'), { ...filled, lng: 'en' });
    return options.markMissing() ? `${MISSING_MARK}${english}` : english;
  };
  return Object.assign(translate, { missing });
}

let marking = false;

/** Called once by a test build, so that a gap is seen before a member sees it. */
export function markMissingText(): void {
  marking = true;
}

export const translate = createTranslator(
  { en: resourcesOf('en'), kn: resourcesOf('kn') },
  { markMissing: () => marking },
);
