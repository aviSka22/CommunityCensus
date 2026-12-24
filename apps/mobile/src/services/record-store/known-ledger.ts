import type { Transaction } from '@/storage/database';

import { readStatus, writeStatus } from './phone-status';
import type { Receipt, VerifiedResend } from './types';

/**
 * Which entries of the server's ledger count for this file. After a restore the server begins a new
 * epoch, and an instruction that it signs says which entries the restore has left.
 */
export interface KnownLedger {
  /** 1 until a verified instruction raises it, one epoch at a time. Nothing else ever does. */
  readonly ledgerEpoch: number;
  /** For each epoch that an instruction began, its floor: the last entry that was left. */
  readonly floors: Readonly<Record<string, number>>;
}

function floorsIn(text: string): KnownLedger['floors'] {
  try {
    return (JSON.parse(text) as KnownLedger['floors'] | null) ?? {};
  } catch {
    // Without a floor no older entry counts, and what stands on one goes again.
    return {};
  }
}

export async function ledgerIn(from: Pick<Transaction, 'all'>): Promise<KnownLedger> {
  return {
    ledgerEpoch: Number((await readStatus(from, 'ledger_epoch')) || 1),
    floors: floorsIn((await readStatus(from, 'epoch_floors')) || '{}'),
  };
}

/** What counts once this instruction is followed. */
export const raisedBy = (
  { floors }: KnownLedger,
  { ledger_epoch: ledgerEpoch, floor }: VerifiedResend,
): KnownLedger => ({ ledgerEpoch, floors: { ...floors, [ledgerEpoch]: floor } });

export async function writeLedger(to: Transaction, { ledgerEpoch, floors }: KnownLedger) {
  await writeStatus(to, 'ledger_epoch', String(ledgerEpoch));
  await writeStatus(to, 'epoch_floors', JSON.stringify(floors));
}

/**
 * Whether the server still has an entry, by all that it has signed: the entry is of the epoch that
 * the phone goes by, or every restore since has left it where it stood (PA-25). Nothing is known of
 * an epoch whose instruction is missing, so an older entry does not count then.
 */
export function isInLedger(
  { ledger_epoch: epoch, ledger_no: number }: Pick<Receipt, 'ledger_epoch' | 'ledger_no'>,
  { ledgerEpoch, floors }: KnownLedger,
): boolean {
  if (epoch > ledgerEpoch) return false;
  for (let later = epoch + 1; later <= ledgerEpoch; later += 1) {
    const floor = floors[later];
    if (floor === undefined || number > floor) return false;
  }
  return true;
}
