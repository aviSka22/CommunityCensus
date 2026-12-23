import { readStatus, writeStatus } from './phone-status';
import { BYTE_FORMAT } from './serialise';
import type { StoreTools } from './tools';
import type { Place } from './types';

/** What a service above the store notes. Each other key has its one writer here. */
export type NotedKey = 'min_heard_build' | 'min_heard_at' | 'update_told' | 'update_dismissed';

/** What the phone knows of itself for one member, where it is no household. */
export interface Status {
  /** What stands under these keys. Null where nothing does, and empty is the same as nothing. */
  readStatus<Key extends string>(
    keys: readonly Key[],
  ): Promise<Readonly<Record<Key, string | null>>>;
  /** All of them in one step. Null leaves a key empty, for no row is ever taken away. */
  writeStatus(values: Readonly<Partial<Record<NotedKey, string | null>>>): Promise<void>;
  /** The place of the household that was saved last, or of an open draft that is newer. */
  lastPlace(): Promise<Place | null>;
  /** The sub-community that the household saved last gave, by its code. */
  lastSubCommunity(): Promise<string | null>;
  /** The day in India on which the server had no answer left for "already counted?" (S15). */
  onlineStopDay(): Promise<string | null>;
  stopOnlineChecks(day: string): Promise<void>;
}

/**
 * Of an open draft that was worked on after the last Save. The rows of `record` are in its order. The
 * change of a saved household says where that family lives, and not where the member is now.
 */
const PLACE_OF_NEWER_DRAFT = `SELECT place FROM draft
  WHERE place IS NOT NULL AND base_rev = 0 AND updated_at > coalesce(
    (SELECT first_saved_at FROM record ORDER BY rowid DESC LIMIT 1), '')
  ORDER BY updated_at DESC, rowid DESC LIMIT 1`;

export async function openStatus(
  { member, write }: StoreTools,
  deviceCode: string,
): Promise<Status> {
  await write(async (transaction) => {
    const known = {
      device_code: deviceCode,
      byte_format: String(BYTE_FORMAT),
      // Written before the first reservation, so that a crash after it leaves no second gap.
      ref_counter:
        (await readStatus(transaction, 'ref_counter')) ?? String(member.references.usedTo),
    };
    for (const [key, value] of Object.entries(known)) {
      if ((await readStatus(transaction, key)) !== value) {
        await writeStatus(transaction, key, value);
      }
    }
  });

  return {
    async readStatus<Key extends string>(keys: readonly Key[]) {
      const rows = await member.database.all<{ key: string; value: string }>(
        `SELECT key, value FROM phone_status WHERE key IN (${keys.map(() => '?').join(', ')})`,
        ...keys,
      );
      const values = new Map(rows.map(({ key, value }) => [key, value === '' ? null : value]));
      return Object.fromEntries(keys.map((key) => [key, values.get(key) ?? null])) as Record<
        Key,
        string | null
      >;
    },
    writeStatus: (values) =>
      write(async (transaction) => {
        for (const [key, value] of Object.entries(values)) {
          await writeStatus(transaction, key, value ?? '');
        }
      }),
    async lastPlace() {
      const [draft] = await member.database.all<{ place: string }>(PLACE_OF_NEWER_DRAFT);
      const place = draft?.place ?? (await readStatus(member.database, 'last_place'));
      return place === null ? null : (JSON.parse(place) as Place);
    },
    lastSubCommunity: () => readStatus(member.database, 'last_sub_community'),
    onlineStopDay: () => readStatus(member.database, 'already_counted_stop_day'),
    stopOnlineChecks: (day) =>
      write((transaction) => writeStatus(transaction, 'already_counted_stop_day', day)),
  };
}
