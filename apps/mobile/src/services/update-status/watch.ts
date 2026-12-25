import type { RecordStore } from '@/services/record-store/store';
import type { Clock } from '@/storage/ports';

import { decide, type UpdateStatus } from './decide';

/** Keys of `phone_status`: what the check-in writes (S17, S29), and what is noted here. */
const KEYS = [
  ...(['min_collect_build', 'min_collect_now', 'min_heard_build', 'min_heard_at'] as const),
  ...(['latest_build', 'latest_version', 'update_told', 'update_dismissed'] as const),
  ...(['server_time', 'store_url'] as const),
] as const;

export interface UpdateNews {
  readonly status: UpdateStatus;
  /** Where the newer app is found. */
  readonly link: string;
}

export interface UpdateWatchParts {
  /** The notes of who is signed in. Null where nobody is, and at a closed gate. */
  readonly records: () => Pick<RecordStore, 'memberId' | 'readStatus' | 'writeStatus'> | null;
  /** The build number of this app. 0 where it has none. */
  readonly build: number;
  /** Where this build itself says that the app is found, until the server has said it. */
  readonly link: string;
  readonly clock: Clock;
}

export interface UpdateWatch {
  readonly state: () => UpdateNews;
  readonly subscribe: (listener: () => void) => () => void;
  /** Reads what the phone has noted. It asks nobody, and a phone that cannot read stops nobody. */
  look(): Promise<UpdateNews>;
  /** The member has read what there is to say, and goes on. */
  goOn(): Promise<void>;
}

/** Whether a newer app is to be told of, and whether new households are stopped (activity 9). */
export function createUpdateWatch({ records, build, link, clock }: UpdateWatchParts): UpdateWatch {
  const listeners = new Set<() => void>();
  const nothing: UpdateNews = { status: { kind: 'none' }, link };
  let news = nothing;
  /** One after the other, so that the last word is the newest. */
  let turn: Promise<unknown> = Promise.resolve();

  function become(next: UpdateNews): void {
    if (JSON.stringify(next) === JSON.stringify(news)) return;
    news = next;
    listeners.forEach((listener) => listener());
  }

  async function read(): Promise<void> {
    const store = records();
    if (store === null) return become(nothing);
    const { store_url: said, ...noted } = await store.readStatus(KEYS);
    const { status, note } = decide(noted, build, clock.now().getTime());
    if (note !== null) await store.writeStatus(note);
    // Someone else has signed in meanwhile. What their own file says is asked next.
    if (records() === store) become({ status, link: said ?? link });
  }

  const inTurn = (work: () => Promise<void>) => {
    turn = turn.then(work).catch(() => undefined);
    return turn;
  };

  return {
    state: () => news,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async look() {
      await inTurn(read);
      return news;
    },
    async goOn() {
      const { status } = news;
      const store = records();
      if (status.kind === 'none' || store === null) return;
      // The page goes, also where the phone could not write it down. It is then said once more.
      become({ ...news, status: { ...status, isNew: false } });
      await inTurn(() =>
        store.writeStatus(
          status.kind === 'required'
            ? { update_told: status.told }
            : { update_dismissed: String(status.build) },
        ),
      );
    },
  };
}
