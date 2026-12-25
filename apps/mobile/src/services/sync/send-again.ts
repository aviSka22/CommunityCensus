import { applyMove, type Evidence } from '@/services/record-store/moves';
import type { Transaction } from '@/storage/database';

import { CHECKIN_STRUCTURE } from './answer-part';

/**
 * The server has lost a household, by its own signed word, and this phone still has every byte: it
 * goes back to Saved, and goes again. Its receipt stays as history.
 *
 * After a restore that is the revision that the server had: an instruction names a floor and no
 * household, and the server can still have this one. What a held list leaves out it has not at all.
 * Then the newest goes, with a change that did not reach it before.
 */
export async function sendAgain(
  transaction: Transaction,
  structure: number,
  recordId: string,
  evidence: Extract<Evidence, { kind: 'resend_verified' | 'held_missing' }>,
): Promise<void> {
  await applyMove(transaction, recordId, 'saved', evidence);
  await transaction.run('UPDATE record SET trim_at = NULL WHERE id = ?', recordId);
  if (structure < CHECKIN_STRUCTURE || evidence.kind === 'held_missing') return;
  await transaction.run('UPDATE record SET resend_rev = received_rev WHERE id = ?', recordId);
}
