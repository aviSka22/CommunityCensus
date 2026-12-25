import { inIndia } from '@/i18n/format/india';

/** What this phone has noted of newer apps, as it stands in `phone_status`. Never a question to the server. */
export interface Noted {
  /** The lowest build on which a new household may be begun (S17). */
  readonly min_collect_build: string | null;
  /** `true` where older builds damage what they collect: then nobody is given time (PA-51). */
  readonly min_collect_now: string | null;
  /** The first minimum above this build that the phone heard of, and when. */
  readonly min_heard_build: string | null;
  readonly min_heard_at: string | null;
  /** The newest time that the server has told (S17). */
  readonly server_time: string | null;
  /** The newest build in the store, and what members call it (S29). */
  readonly latest_build: string | null;
  readonly latest_version: string | null;
  /** What the member has read of a minimum, and the newest build that they have gone past. */
  readonly update_told: string | null;
  readonly update_dismissed: string | null;
}

/** `isNew`: the member has not gone on from the page that says so. */
export type UpdateStatus =
  | { readonly kind: 'none' }
  | {
      readonly kind: 'available';
      readonly build: number;
      readonly version: string | null;
      readonly isNew: boolean;
    }
  | {
      readonly kind: 'required';
      /** The day in India from which no new household can be begun, as 2026-12-22. */
      readonly stopsOn: string;
      /** That day has come. Whatever is on the phone is still finished, changed and sent (PA-34). */
      readonly isStopped: boolean;
      /** What `update_told` says once the member has read it. */
      readonly told: string;
      readonly isNew: boolean;
    };

/** Whether this app is too old to begin a new household. It stops nothing else. */
export const stopsNew = (status: UpdateStatus): boolean =>
  status.kind === 'required' && status.isStopped;

export interface Decided {
  readonly status: UpdateStatus;
  /** What has to be noted now, because this is the first time that it is heard, or it is over. */
  readonly note: Pick<Noted, 'min_heard_build' | 'min_heard_at'> | null;
}

/** For how long new households are still begun on a build that is too old (S18, PA-34). */
const DAYS_LEFT = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

const numberIn = (noted: string | null): number =>
  noted !== null && /^\d{1,9}$/.test(noted) ? Number(noted) : 0;
const dayInIndia = (moment: number): string => inIndia(new Date(moment)).toISOString().slice(0, 10);

/**
 * `build` is 0 where the app does not know its own: a developer's. It is told of nothing. `clock` is
 * that of the phone. One that stands behind what the server has told would let the days begin too
 * early, and they would be over once it is set right.
 */
export function decide(noted: Noted, build: number, clock: number): Decided {
  const now = Math.max(clock, Date.parse(noted.server_time ?? '') || 0);
  const minimum = numberIn(noted.min_collect_build);
  const heardBuild = numberIn(noted.min_heard_build);
  if (build === 0 || minimum <= build) {
    return {
      status: availableIn(noted, build),
      note: heardBuild === 0 ? null : { min_heard_build: null, min_heard_at: null },
    };
  }
  // A minimum that rises again while the days run gives no new days. A build that has come over the
  // first one, and is too old once more, begins anew.
  const heardAt = heardBuild > build ? Date.parse(noted.min_heard_at ?? '') : Number.NaN;
  // The phone's clock was ahead when it heard. The member is not given more days than there are.
  const isNoted = heardAt <= now;
  const from = isNoted ? heardAt : now;
  const stopsOn = dayInIndia(from + DAYS_LEFT * DAY_MS);
  const isStopped = noted.min_collect_now === 'true' || dayInIndia(now) >= stopsOn;
  const told = `${isStopped ? 'stopped' : 'required'}:${minimum}`;
  return {
    status: { kind: 'required', stopsOn, isStopped, told, isNew: noted.update_told !== told },
    note: isNoted
      ? null
      : { min_heard_build: String(minimum), min_heard_at: new Date(now).toISOString() },
  };
}

function availableIn(noted: Noted, build: number): UpdateStatus {
  const latest = numberIn(noted.latest_build);
  if (build === 0 || latest <= build) return { kind: 'none' };
  const isNew = latest > numberIn(noted.update_dismissed);
  return { kind: 'available', build: latest, version: noted.latest_version, isNew };
}
