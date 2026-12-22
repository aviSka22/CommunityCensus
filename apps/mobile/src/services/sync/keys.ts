import { fromBase64 } from './base64';

/** Whose receipts the app believes, by key ID: the key that signs now, and the spare. */
export type TrustedKeys = ReadonlyMap<string, Uint8Array>;

/** From the build's configuration (config/receipt-keys.ts), which has checked them. */
export function trustedKeys(
  keys: readonly { readonly key_id: string; readonly public_key: string }[],
): TrustedKeys {
  const trusted = new Map<string, Uint8Array>();
  for (const { key_id, public_key } of keys) {
    const bytes = fromBase64(public_key);
    if (bytes !== null) trusted.set(key_id, bytes);
  }
  return trusted;
}
