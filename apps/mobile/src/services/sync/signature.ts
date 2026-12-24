import { ed25519 } from '@noble/curves/ed25519.js';

import { fromBase64 } from './base64';
import type { TrustedKeys } from './keys';

/** What stands beside the fields of every text that the server signs. */
interface Signed {
  readonly key_id: string;
  readonly signature: string;
}

/** Whether something from the network has every one of these fields, as a text or as a number. */
export function hasFields(
  said: unknown,
  { texts, numbers }: { readonly texts: readonly string[]; readonly numbers: readonly string[] },
): boolean {
  if (typeof said !== 'object' || said === null) return false;
  const fields = said as Readonly<Record<string, unknown>>;
  return (
    texts.every((name) => typeof fields[name] === 'string') &&
    numbers.every((name) => Number.isSafeInteger(fields[name]))
  );
}

/**
 * The one check of a signature, for all four texts of data/reference/receipt/README.md. Says what
 * failed, the key before the signature, or null where the server signed these very words.
 */
export function failedSignature(
  { key_id, signature }: Signed,
  text: string,
  keys: TrustedKeys,
): 'key_id' | 'signature' | null {
  const key = keys.get(key_id);
  if (key === undefined) return 'key_id';
  const bytes = fromBase64(signature);
  if (bytes === null) return 'signature';
  try {
    // By the letter of RFC 8032, and not by the looser rule that is the library's own choice.
    const isGood = ed25519.verify(bytes, new TextEncoder().encode(text), key, { zip215: false });
    return isGood ? null : 'signature';
  } catch {
    // The library throws at a signature that is too short or too long.
    return 'signature';
  }
}
