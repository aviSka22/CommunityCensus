import { applyMove, type Evidence } from '@/services/record-store/moves';
import type { Transaction } from '@/storage/database';

import { CHECKIN_STRUCTURE } from './answer-part';

/**
 * The server has lost a household, by its own signed word, and this phone still has every byte: it
 * goes back to Saved, and the revision that the server had goes again. Its receipt stays as history.
 */
export async function sendAgain(
  transaction: Transaction,
  structure: number,
  recordId: string,
  evidence: Extract<Evidence, { kind: 'resend_verified' | 'held_missing' }>,
): Promise<void> {
  await applyMove(transaction, recordId, 'saved', evidence);
  await transaction.run('UPDATE record SET trim_at = NULL WHERE id = ?', recordId);
  if (structure < CHECKIN_STRUCTURE) return;
  await transaction.run('UPDATE record SET resend_rev = received_rev WHERE id = ?', recordId);
}
