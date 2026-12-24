import { readStatus, writeStatus } from './phone-status';
import { BYTE_FORMAT } from './serialise';
import type { StoreTools } from './tools';
import type { Place } from './types';

/** What the phone knows of itself for one member, where it is no household. */
export interface Status {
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
