const KANNADA_ZERO = 0x0ce6;

/** Kannada digits, which a Kannada keyboard gives, become the digits that the app stores. */
export const toLatinDigits = (text: string): string =>
  text.replaceAll(/[೦-೯]/g, (digit) => String((digit.codePointAt(0) as number) - KANNADA_ZERO));
