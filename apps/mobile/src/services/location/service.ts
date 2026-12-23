import type {
  DraftLocation,
  Location,
  Reading,
  RecordContent,
  YesOrNo,
} from '@/services/record-store/types';
import type { Clock } from '@/storage/ports';

/** A place as the phone gives it. */
export interface Fix {
  readonly latitude: number;
  readonly longitude: number;
  /** In metres. A phone does not always say it. */
  readonly accuracy: number | null;
}

/** What the looking needs of the phone. The app's own is `platform.ts`. */
export interface LocationPlatform {
  /** Whether the system's question was put on this phone. It is put once, after the app's own page. */
  wasAsked(): boolean;
  /** Puts it, and comes back when there is an answer, whatever it is. */
  ask(): Promise<void>;
  isAllowed(): Promise<boolean>;
  /** Listens to where the phone is until what it gives back is called. */
  watch(onFix: (fix: Fix) => void): Promise<() => void>;
}

/**
 * How long one attempt lasts at most. The server has the same number in its setting
 * `location_try_seconds`, which no route sends: whoever changes one changes the other.
 */
export const TRY_SECONDS = 60;
/** As good as this is good enough, and ends the attempt (engineering default). */
const GOOD_METRES = 20;
/** What may be this far off names no village, and is no reading. */
const USELESS_METRES = 100_000;

/** Null where the phone does not say how far off it may be, or gives what is no place. */
function readingOf({ latitude, longitude, accuracy }: Fix, now: Date): Reading | null {
  const isPlace = Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
  // An iPhone says with a number below 0 that it does not know.
  const isKnown = accuracy !== null && accuracy >= 0 && accuracy < USELESS_METRES;
  if (!isPlace || !isKnown) return null;
  return {
    lat_ud: Math.round(latitude * 1_000_000),
    lon_ud: Math.round(longitude * 1_000_000),
    // Never nearer than the phone says.
    accuracy_m: Math.ceil(accuracy),
    at: `${now.toISOString().slice(0, 19)}Z`,
  };
}

/** What an attempt has come to so far. */
export type Found = Pick<DraftLocation, 'reading' | 'state'>;

interface Looking {
  readonly platform: Pick<LocationPlatform, 'isAllowed' | 'watch'>;
  readonly clock: Clock;
  /** The best one of the attempts before. It stays until a better one comes. */
  readonly held: Reading | null;
  readonly tell: (found: Found) => void;
}

/**
 * Looks for where the phone is, for a minute at most, and tells each better reading as it comes.
 * It gives back what stops it. Once it has ended or was stopped, nothing listens to the phone any
 * more, and nothing is told any more. It never fails.
 */
export function look({ platform, clock, held, tell }: Looking): () => void {
  let best = held;
  let isOver = false;
  let unwatch: (() => void) | null = null;

  function stop(): void {
    isOver = true;
    clearTimeout(timer);
    unwatch?.();
    unwatch = null;
  }
  function end(without: 'none' | 'refused' = 'none'): void {
    if (isOver) return;
    stop();
    tell({ reading: best, state: best === null ? without : 'found' });
  }
  const timer = setTimeout(() => end(), TRY_SECONDS * 1000);

  function hear(fix: Fix): void {
    // One can still be on its way when the phone is told to stop.
    if (isOver) return;
    const reading = readingOf(fix, clock.now());
    if (reading === null || (best !== null && reading.accuracy_m >= best.accuracy_m)) return;
    best = reading;
    if (best.accuracy_m <= GOOD_METRES) end();
    else tell({ reading: best, state: 'trying' });
  }

  async function begin(): Promise<void> {
    if (!(await platform.isAllowed())) return end('refused');
    if (isOver) return;
    const stopWatching = await platform.watch(hear);
    // It was over before the phone was ready, so nobody has stopped this one.
    if (isOver) stopWatching();
    else unwatch = stopWatching;
  }
  begin().catch(() => end());
  return stop;
}

/** What the location of a household is made of when it is saved. */
export interface Looked {
  readonly atHome: YesOrNo | null;
  readonly location: DraftLocation | null;
}
export interface FinalLocation {
  readonly location: Location;
  readonly flags: readonly string[];
}

/**
 * What the record says: the reading, or the reason why there is none. Null where the district
 * wants a reading, there is none, and the collector was not asked yet why.
 */
export function finalLocation({ atHome, location }: Looked): FinalLocation | null {
  const without = (reason: Exclude<Location, Reading>['reason'], ...flags: string[]) => ({
    location: { reason },
    flags,
  });
  if (atHome === 'no') return without('met_elsewhere');
  if (location === null) return without('no_reading');
  const { rule, reading, state, why } = location;
  if (rule === 'off') return without('rule_off');
  if (reading !== null) return { location: reading, flags: [] };
  if (rule !== 'required')
    return without(state === 'refused' ? 'permission_refused' : 'no_reading');
  return why === undefined ? null : without(why, 'location_missing');
}

/**
 * What the draft holds while a saved household is changed (S16). Nobody looks again then, so the
 * next record says the same of the location as this one.
 */
export function savedLocation({
  location,
  flags,
}: Pick<RecordContent, 'location' | 'flags'>): DraftLocation | null {
  if (!('reason' in location)) return { rule: 'try', reading: location, state: 'found' };
  const { reason } = location;
  const none = { reading: null, state: 'none' } as const;
  if (reason === 'met_elsewhere') return null;
  if (reason === 'rule_off') return { rule: 'off', ...none };
  if (reason === 'no_reading') return { rule: 'try', ...none };
  if (flags.includes('location_missing')) return { rule: 'required', ...none, why: reason };
  return { rule: 'try', reading: null, state: 'refused' };
}
