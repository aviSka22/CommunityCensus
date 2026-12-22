import type { Transaction } from '@/storage/database';

/** The keys of `phone_status` are in docs/data-dictionary.md. */
export async function readStatus(
  from: Pick<Transaction, 'all'>,
  key: string,
): Promise<string | null> {
  const [row] = await from.all<{ value: string }>(
    'SELECT value FROM phone_status WHERE key = ?',
    key,
  );
  return row?.value ?? null;
}

export const writeStatus = (to: Transaction, key: string, value: string): Promise<void> =>
  to.run(
    'INSERT INTO phone_status (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
    key,
    value,
  );
