/**
 * The comparison key, version 1: two texts with the same key are the same name, typed differently.
 * The server makes the same key (`server/app/core/text/comparison_key.py`), and both are held to
 * `data/reference/text/comparison-key-v1.json`. A key is only compared, never shown or saved as a
 * name. Another rule is another version, beside this one.
 */
export const comparisonKey = (text: string): string =>
  text
    .normalize('NFC')
    .replace(/[\u200C\u200D.]/g, '')
    .toLowerCase()
    // What stood on both sides of a joiner can now be one letter.
    .normalize('NFC');
