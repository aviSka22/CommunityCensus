import { readStatus, writeStatus } from './phone-status';
import { BYTE_FORMAT } from './serialise';
import type { StoreTools } from './tools';
import type { Place } from './types';

/** What the phone knows of itself for one member, where it is no household. */
export interface Status {
  /** The place of the last household saved. */
  lastPlace(): Promise<Place | null>;
}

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
      const place = await readStatus(member.database, 'last_place');
      return place === null ? null : (JSON.parse(place) as Place);
    },
  };
}
