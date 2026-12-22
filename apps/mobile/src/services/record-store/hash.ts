import { toHex } from '@/storage/hex';
import type { Sha256 } from '@/storage/ports';

/** SHA-256 over exactly these bytes, in lower-case hex. */
export const hashOf = async (sha256: Sha256, bytes: Uint8Array): Promise<string> =>
  toHex(await sha256(bytes));
