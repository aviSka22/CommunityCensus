/** Kills while a record is being saved: what each one left, and when the next one falls. */

/** What the self-check screen says of the member's store. */
export interface Held {
  readonly records: number;
  /** Of the records, those whose bytes still have their hash. */
  readonly verified: number;
  /** The steps of the unfinished forms, or `none`. */
  readonly drafts: string;
}

/** The app died after the record was written, or before it, with the form still there. */
export type Fate = 'saved' | 'kept';

/** Throws on anything between the two: a half record, a second one, or a form that is gone. */
export function fateOf(before: number, { records, verified, drafts }: Held): Fate {
  if (verified === records) {
    if (records === before + 1 && drafts === 'none') return 'saved';
    if (records === before && drafts === 'review') return 'kept';
  }
  throw new Error(
    `neither saved nor kept: ${records} held after ${before}, ${verified} verified, drafts: ${drafts}`,
  );
}

/** How long after the tap the app is killed. Below 0 the kill sets out before the tap. */
export interface Aim {
  readonly wait: number;
  readonly step: number;
  readonly last: Fate | null;
}
export const FIRST_AIM: Aim = { wait: 100, step: 80, last: null };
const FINEST_MS = 10;
const WIDEST_MS = 320;

/**
 * Sooner after a saved record, later after a form that was kept, in ever smaller steps while the
 * two take turns. So the kills gather around the moment at which the record is written, however
 * fast the machine is. A step grows less than it shrinks, or the steps would go round for ever.
 */
export function steer({ wait, step, last }: Aim, fate: Fate): Aim {
  const wanted = last === null ? step : last === fate ? step * 1.5 : step / 2;
  const next = Math.min(Math.max(wanted, FINEST_MS), WIDEST_MS);
  return { wait: wait + (fate === 'kept' ? next : -next), step: next, last: fate };
}

/** A moment by chance around the aim. */
const SPREAD_MS = 60;
export const around = ({ wait }: Aim, chance: number) =>
  Math.round(wait + (chance - 0.5) * SPREAD_MS);
