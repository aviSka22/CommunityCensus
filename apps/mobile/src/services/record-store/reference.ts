import type { ReservedReferences } from '@/storage/member-files';

/** So many are reserved at a time. A lost file or a crash leaves a gap of at most so many. */
const AT_A_TIME = 10;

/** `K7FM-0042`: the phone's code from the server, and this phone's own count. */
export const referenceOf = (deviceCode: string, count: number): string =>
  `${deviceCode}-${String(count).padStart(4, '0')}`;

/**
 * The number after the last one used. It is given out only when the phone has written down, outside
 * the member's file, that numbers up to it are taken: a fresh file then begins above it (PA-47).
 */
export async function nextCount(used: number, references: ReservedReferences): Promise<number> {
  const next = used + 1;
  const reservedTo = references.reservedTo();
  if (reservedTo === null || next > reservedTo) await references.reserveTo(used + AT_A_TIME);
  return next;
}
