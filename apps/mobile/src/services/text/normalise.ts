const LONE_SURROGATE = /[\uD800-\uDFFF]/gu;
/**
 * Control characters, one of which no database takes in a text, and Unicode's spaces. The joiners
 * of Kannada (U+200C, U+200D) are neither.
 */
const SPACES =
  /[\u0000-\u0020\u007F-\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]+/g;

/**
 * Text as it is saved: Unicode NFC, no space at either end, one space between words. Never while
 * it is typed: that breaks a Kannada keyboard.
 */
export const normaliseForSave = (text: string): string =>
  text
    .replace(LONE_SURROGATE, '\uFFFD')
    .normalize('NFC')
    .replace(SPACES, ' ')
    .replace(/^ | $/g, '');
