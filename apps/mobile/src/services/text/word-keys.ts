import { comparisonKey } from './comparison-key';
import { toLatinDigits } from './digits';

/**
 * Spaces, brackets, hyphens and the like: all of ASCII, Latin-1 and General Punctuation that is no
 * letter, digit, full stop or joiner, and the full stops of the Indian scripts. The server has the
 * same list, because the two sides know different versions of Unicode.
 */
const BETWEEN_WORDS =
  /[\u0000-\u002D\u002F\u003A-\u0040\u005B-\u0060\u007B-\u00BF\u00D7\u00F7\u0964\u0965\u1680\u2000-\u200B\u200E-\u206F\u3000\uFEFF]+/;

const wordsOf = (text: string): readonly string[] => text.normalize('NFC').split(BETWEEN_WORDS);
const keyOf = (word: string): string => toLatinDigits(comparisonKey(word));

/**
 * The words by which the name of a place is found, version 1: each key once, the word that the
 * name begins with first. A word begins after a full stop too, and does not end at one:
 * "K.R.Nagar" is found by "KR Nagar" and by "Nagar".
 *
 * The app's list of places is built with the same rule (`server/app/core/text/word_keys.py`), and
 * both are held to `data/reference/text/word-keys-v1.json`. Another rule is another version.
 */
export const wordKeys = (name: string): readonly string[] => {
  const keys = new Set(
    wordsOf(name).flatMap((word) => {
      const parts = word.split('.');
      return parts.map((_, first) => keyOf(parts.slice(first).join('')));
    }),
  );
  keys.delete('');
  return [...keys];
};

/** The words that somebody typed. They find a name when each of them begins one of its keys. */
export const typedWordKeys = (text: string): readonly string[] =>
  wordsOf(text)
    .map(keyOf)
    .filter((word) => word !== '');
