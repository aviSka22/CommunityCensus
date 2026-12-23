import type { RecordStore } from '@/services/record-store/store';

/** How many households a member has on this phone. */
export interface HouseholdCount {
  readonly all: number;
  /**
   * Those of them that are not yet at the server. They count also in a file that was set aside:
   * the member saved them, and nothing may call them sent.
   */
  readonly waiting: number;
}

/** The one way to count them, so that every page says the same. `kept` wait in files set aside. */
export async function countHouseholds(
  records: Pick<RecordStore, 'countByState'>,
  kept: number,
): Promise<HouseholdCount> {
  const { saved, received, held, secured, trimmed } = await records.countByState();
  const waiting = saved + kept;
  return { all: waiting + received + held + secured + trimmed, waiting };
}
