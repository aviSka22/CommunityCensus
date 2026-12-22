/** Lakh and crore grouping, Latin digits, the same in both languages: 1234567 is 12,34,567. */
export function formatNumber(value: number): string {
  const [whole = '', fraction] = String(Math.abs(value)).split('.');
  const lastThree = whole.slice(-3);
  const rest = whole.slice(0, -3).replaceAll(/\B(?=(\d{2})+$)/g, ',');
  const grouped = rest === '' ? lastThree : `${rest},${lastThree}`;
  return `${value < 0 ? '-' : ''}${grouped}${fraction === undefined ? '' : `.${fraction}`}`;
}

const KANNADA_ZERO = 0x0ce6;

/** Kannada digits, which a Kannada keyboard gives, become the digits that the app stores. */
export function toLatinDigits(text: string): string {
  return text.replaceAll(/[೦-೯]/g, (digit) =>
    String((digit.codePointAt(0) as number) - KANNADA_ZERO),
  );
}
