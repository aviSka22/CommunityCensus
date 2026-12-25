import type { SentRequest } from '@/network/client';
import { fromBase64, toBase64 } from '@/services/sync/base64';
import { toHex } from '@/storage/hex';
import type { Sha256 } from '@/storage/ports';

/** Of SHA-256, in bytes. No secret here is longer. */
const BLOCK = 64;

const utf8 = (text: string) => new TextEncoder().encode(text);

/** HMAC (RFC 2104) with SHA-256. */
async function hmac(key: Uint8Array, message: Uint8Array, sha256: Sha256): Promise<Uint8Array> {
  const hashBehind = (fill: number, bytes: Uint8Array) => {
    const all = new Uint8Array(BLOCK + bytes.length).fill(fill, 0, BLOCK);
    key.forEach((byte, at) => (all[at] = byte ^ fill));
    all.set(bytes, BLOCK);
    return sha256(all);
  };
  return hashBehind(0x5c, await hashBehind(0x36, message));
}

/** What a proof is made over. The server writes the same four lines (`data/reference/step-up/`). */
export const textUnderProof = async (
  nonce: string,
  { method, path, body }: SentRequest,
  sha256: Sha256,
): Promise<string> => [nonce, method, path, toHex(await sha256(utf8(body)))].join('\n');

/**
 * That whoever holds this secret answers this challenge for this one request. The body is the very
 * text that is sent: an object that is written a second time can come out in other words.
 */
export async function proofOf(
  secret: string,
  nonce: string,
  sent: SentRequest,
  sha256: Sha256,
): Promise<string> {
  const key = fromBase64(secret);
  if (key === null) throw new Error('The secret cannot be read.');
  const text = await textUnderProof(nonce, sent, sha256);
  return toBase64(await hmac(key, utf8(text), sha256));
}
