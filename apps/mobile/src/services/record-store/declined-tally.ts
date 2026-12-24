import type { Transaction } from '@/storage/database';

import type { Declined } from './types';

/**
 * One more family of this village did not agree to be counted. Nothing says which one: of the time,
 * only the day is kept, because the time of the last change is the time of a visit.
 */
export async function countDeclined(
  transaction: Transaction,
  villageId: string,
  at: string,
): Promise<void> {
  const day = at.slice(0, 10);
  const counted = await transaction.all(
    'SELECT count FROM declined_tally WHERE village_id = ?',
    villageId,
  );
  await (counted.length === 0
    ? transaction.run(
        'INSERT INTO declined_tally (village_id, count, changed_at) VALUES (?, 1, ?)',
        villageId,
        day,
      )
    : transaction.run(
        'UPDATE declined_tally SET count = count + 1, changed_at = ? WHERE village_id = ?',
        day,
        villageId,
      ));
}

export const tallyIn = (from: Pick<Transaction, 'all'>): Promise<readonly Declined[]> =>
  from.all<Declined>(
    'SELECT village_id AS villageId, count FROM declined_tally ORDER BY village_id',
  );
