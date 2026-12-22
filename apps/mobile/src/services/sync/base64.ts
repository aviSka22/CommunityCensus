const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Standard base64 with its padding. The phone's engine has none of its own for bytes. */
export function toBase64(bytes: Uint8Array): string {
  let text = '';
  for (let at = 0; at < bytes.length; at += 3) {
    const [one = 0, two = 0, three = 0] = bytes.subarray(at, at + 3);
    const bits = (one << 16) | (two << 8) | three;
    text +=
      LETTERS.charAt(bits >> 18) +
      LETTERS.charAt((bits >> 12) & 63) +
      (at + 1 < bytes.length ? LETTERS.charAt((bits >> 6) & 63) : '=') +
      (at + 2 < bytes.length ? LETTERS.charAt(bits & 63) : '=');
  }
  return text;
}

/** The bytes, or null for a text that is not base64 written in its one right way. */
export function fromBase64(text: string): Uint8Array | null {
  const letters = text.replace(/=+$/, '');
  const bytes = new Uint8Array(Math.floor((letters.length * 3) / 4));
  let bits = 0;
  for (let at = 0; at < letters.length; at += 1) {
    const value = LETTERS.indexOf(letters.charAt(at));
    if (value === -1) return null;
    bits = ((bits << 6) | value) & 0xffffff;
    // Every letter but the first of four ends a byte.
    if (at % 4 > 0) bytes[Math.floor((at * 3) / 4)] = (bits >> (6 - 2 * (at % 4))) & 0xff;
  }
  return toBase64(bytes) === text ? bytes : null;
}
