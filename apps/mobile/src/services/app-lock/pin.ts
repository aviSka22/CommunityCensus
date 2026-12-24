import { toHex } from '@/storage/hex';
import type { Random, Sha256 } from '@/storage/ports';

/** Whoever holds one of these roles sees more than their own families, and has a longer PIN. */
const LONGER: readonly string[] = ['owner', 'super_admin', 'admin', 'data_team'];

/** By the names that the server has for the roles. S25 brings them; until then nobody has one. */
export const requiredPinLength = (roles: readonly string[]): 4 | 6 =>
  roles.some((role) => LONGER.includes(role)) ? 6 : 4;

const SALT_BYTES = 32;

/** What the phone keeps of a PIN. */
export interface KeptPin {
  readonly salt: string;
  readonly hash: string;
  readonly length: number;
}

/**
 * Not a slow hash: four digits are soon tried out whatever it is, and what keeps them is the
 * phone's secure store (stage S19).
 */
const hashOf = async (salt: string, pin: string, sha256: Sha256): Promise<string> =>
  toHex(await sha256(new TextEncoder().encode(salt + pin)));

export async function keepPin(pin: string, random: Random, sha256: Sha256): Promise<KeptPin> {
  const salt = toHex(random.bytes(SALT_BYTES));
  return { salt, hash: await hashOf(salt, pin, sha256), length: pin.length };
}

export const isPin = async (pin: string, kept: KeptPin, sha256: Sha256): Promise<boolean> =>
  (await hashOf(kept.salt, pin, sha256)) === kept.hash;
