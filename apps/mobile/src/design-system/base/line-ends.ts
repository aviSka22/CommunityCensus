/** Beside a space a line may end already. Beside a digit it may not: a number, a date, a reference. */
const BESIDE = String.raw`[^\s\d\u0CE6-\u0CEF\-–—/]`;
const INSIDE_A_WORD = new RegExp(`(${BESIDE}[-–—/])(?=${BESIDE})`, 'g');

/**
 * Newer Android versions end no line at a hyphen inside a word. Two long names with one between
 * them are then one word, and the phone breaks it at any letter. A space without a width says where
 * a line may end.
 *
 * It is for the drawing alone. What is kept, searched and read aloud is the text itself.
 */
export const withLineEnds = (text: string): string => text.replace(INSIDE_A_WORD, '$1\u200B');
