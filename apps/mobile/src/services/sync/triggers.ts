import type { RecordStore } from '@/services/record-store/store';

import type { Run, Sender } from './sender';

type Households = Pick<RecordStore, 'memberId' | 'sending' | 'subscribe'>;

/** The households that are open on this phone. The app's local store is one. */
export interface OpenHouseholds {
  /** Of who is signed in. Null where nobody is, or where the first gate is closed. */
  readonly records: () => Households | null;
  readonly subscribe: (listener: () => void) => () => void;
}

/** What the sender asks for: the households of this member, and never those of another. */
export const recordsIn = (open: Pick<OpenHouseholds, 'records'>) => (memberId: string) => {
  const records = open.records();
  return records?.memberId === memberId ? records : null;
};

export interface TriggerParts {
  readonly sender: Pick<Sender, 'runOnce'>;
  readonly open: OpenHouseholds;
  /** Calls back each time that the app is brought to the front. */
  readonly onFront: (listener: () => void) => () => void;
}

export interface Triggers {
  /** From here on a run starts by itself. Gives what ends that. */
  start(): () => void;
  /** Null where a run is under way, or nobody is signed in. */
  syncNow(): Promise<Run | null>;
}

/**
 * What starts a run: the app opened or brought to the front, a Save, and Sync now (sync-protocol,
 * section 6). A run never starts another, so a server that puts everything off is asked once each
 * time. S16 adds the waits, the network and the background.
 */
export function createTriggers({ sender, open, onFront }: TriggerParts): Triggers {
  async function run(): Promise<Run | null> {
    const records = open.records();
    if (records === null) return null;
    const over = await sender.runOnce(records.memberId);
    // Someone has signed in during it. Their households were a second trigger, and started none.
    if (over !== null && open.records() !== records) void run();
    return over;
  }

  return {
    syncNow: run,

    start() {
      let followed: Households | null = null;
      let leave = (): void => undefined;
      function follow(): void {
        const records = open.records();
        if (records === followed) return;
        followed = records;
        leave();
        const stop = records?.subscribe((what) => {
          if (what === 'saved') void run();
        });
        leave = () => void stop?.();
        // The app was opened, or a member has signed in.
        void run();
      }
      follow();
      const stops = [open.subscribe(follow), onFront(() => void run())];
      return () => {
        leave();
        stops.forEach((stop) => stop());
      };
    },
  };
}
