/**
 * The ten digits of an Indian mobile number, or null. A number taken from the contacts may carry
 * the country code or a 0 in front. The field gives digits only.
 */
export function tenDigits(typed: string): string | null {
  const digits = typed.replace(/^(91|0)(?=\d{10}$)/, '');
  return /^\d{10}$/.test(digits) ? digits : null;
}
