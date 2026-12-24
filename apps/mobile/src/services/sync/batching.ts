import { gzipSync } from 'fflate';

/** The most households that one request may hold (sync-protocol, section 4). */
export const BATCH = 20;

/** The sizes of a batch. A slow link goes down this ladder, and one that carries goes up again. */
const SIZES = [1, 2, 5, 10, BATCH] as const;

/**
 * The most bytes of households in one request. In base64, with the words around them, they stay
 * below the 6 MiB that the server takes. Twenty of the largest are more than that (found in S08).
 */
export const BATCH_BYTES = 4_400_000;

/** How many households the next request may hold. */
export interface BatchSize {
  now(): number;
  /** The request took too long, or was too large. */
  shrink(): void;
  /** The server has answered. */
  grow(): void;
}

/** Begins where the last run ended. A size that is none of the ladder is the next smaller one. */
export function createBatchSize(from: number = BATCH): BatchSize {
  let at = Math.max(
    0,
    SIZES.findLastIndex((size) => size <= from),
  );
  return {
    now: () => SIZES[at] ?? BATCH,
    shrink() {
      at = Math.max(0, at - 1);
    },
    grow() {
      at = Math.min(SIZES.length - 1, at + 1);
    },
  };
}

/** A body in few bytes, in the app's own code: neither system packs what an app sends (ADR-0028). */
export const gzip = (text: string): Uint8Array => gzipSync(new TextEncoder().encode(text));
