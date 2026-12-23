import { readStatus, writeStatus } from '@/services/record-store/phone-status';
import type { Transaction } from '@/storage/database';

type From = Pick<Transaction, 'all'>;

/** A place in the server's ledger. */
export interface LedgerPlace {
  readonly epoch: number;
  readonly ledger_no: number;
}

/** The numbers of a new epoch begin below the last ones of the epoch before, so the epoch decides. */
export const isLater = (one: LedgerPlace, other: LedgerPlace): boolean =>
  one.epoch === other.epoch ? one.ledger_no > other.ledger_no : one.epoch > other.epoch;

/** How far a file knows the server's ledger. An answer brings only what comes after it. */
export interface Markers {
  /** 1 until a resend instruction raises it. Nothing else ever does. */
  readonly epoch: number;
  /** Up to where the ledger of this epoch is in a copy off the server's site. 0 where none is known. */
  readonly securedUpTo: number;
  /** Up to where the server's later word on the households of this member is known. */
  readonly status: LedgerPlace;
}

const numberIn = async (from: From, key: string, otherwise: number): Promise<number> =>
  Number((await readStatus(from, key)) || otherwise);

/** Null where nothing stands there, or nothing that can be read. */
async function partsIn(from: From, key: string): Promise<unknown> {
  try {
    return JSON.parse((await readStatus(from, key)) || 'null');
  } catch {
    return null;
  }
}

export async function markersIn(from: From): Promise<Markers> {
  const epoch = await numberIn(from, 'ledger_epoch', 1);
  const isOfThisEpoch = (await numberIn(from, 'secured_epoch', 1)) === epoch;
  const status = (await partsIn(from, 'status_marker')) as LedgerPlace | null;
  return {
    epoch,
    securedUpTo: isOfThisEpoch ? await numberIn(from, 'secured_up_to', 0) : 0,
    status: status ?? { epoch: 1, ledger_no: 0 },
  };
}

export const writeStatusMarker = (to: Transaction, { epoch, ledger_no }: LedgerPlace) =>
  writeStatus(to, 'status_marker', JSON.stringify({ epoch, ledger_no }));

/**
 * The households that a restore of the server has lost, and whose details this phone had removed.
 * Only their IDs can still be told, at the next check-in.
 */
export const lostTrimmed = async (from: From): Promise<readonly string[]> =>
  ((await partsIn(from, 'trimmed_above_floor')) as readonly string[] | null) ?? [];

export async function noteLostTrimmed(to: Transaction, recordIds: readonly string[]) {
  const all = new Set([...(await lostTrimmed(to)), ...recordIds]);
  await writeStatus(to, 'trimmed_above_floor', JSON.stringify([...all]));
}
