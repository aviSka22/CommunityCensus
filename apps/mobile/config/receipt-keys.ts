import { createHash } from 'node:crypto';

import type { Variant } from './identity.ts';

/** The public half of one of the server's keys for receipts, as `tools/keys/receipt-keypair` prints it. */
export interface ReceiptKey {
  readonly key_id: string;
  /** Standard base64 of the 32 bytes. */
  readonly public_key: string;
}

const FORM =
  'must be a list of {"key_id", "public_key"}, as tools/keys/receipt-keypair prints them.';

/**
 * The name of a key is worked out from the key itself. A private half put here by mistake has
 * another name, so it stops the build and never goes into an app.
 */
function readKey(said: unknown): ReceiptKey {
  const { key_id, public_key } = (said ?? {}) as Partial<Record<keyof ReceiptKey, unknown>>;
  if (typeof key_id !== 'string' || typeof public_key !== 'string') {
    throw new Error(`RECEIPT_PUBLIC_KEYS ${FORM}`);
  }
  const bytes = Buffer.from(public_key, 'base64');
  const name = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
  if (bytes.length !== 32 || bytes.toString('base64') !== public_key || name !== key_id) {
    throw new Error('RECEIPT_PUBLIC_KEYS holds a key that is not the one its key ID names.');
  }
  return { key_id, public_key };
}

/**
 * Whose receipts a build believes: the key that signs now and the spare (S09). A test build is
 * told by RECEIPT_PUBLIC_KEYS. The real app goes by the file in this folder alone, which stays
 * empty until gate G1, and never holds one of the published test keys, whose private half anyone can
 * read. A build without a key marks nothing as sent.
 */
export function readReceiptKeys(
  variant: Variant,
  given: string | undefined,
  production: readonly unknown[],
  published: readonly { readonly key_id: string }[],
): readonly ReceiptKey[] {
  if (variant === 'production') {
    if (given !== undefined && given !== '') {
      throw new Error('RECEIPT_PUBLIC_KEYS is for test builds only.');
    }
    const keys = production.map(readKey);
    if (keys.some(({ key_id }) => published.some((one) => one.key_id === key_id))) {
      throw new Error('receipt-keys.production.json holds a published test key.');
    }
    return keys;
  }
  if (given === undefined || given === '') return [];
  let said: unknown;
  try {
    said = JSON.parse(given);
  } catch {
    said = null;
  }
  if (!Array.isArray(said)) throw new Error(`RECEIPT_PUBLIC_KEYS ${FORM}`);
  return said.map(readKey);
}
