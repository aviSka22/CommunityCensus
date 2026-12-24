/** What the phone says to the driver of the form's flows: lines of its log, and its screen. */
import type { Held, Stands } from './kills.ts';

/** `store 20 20 none`, from the self-check screen. */
export function heldIn([mark, records, verified, drafts]: readonly string[]): Held | null {
  if (mark !== 'store' || drafts === undefined) return null;
  return { records: Number(records), verified: Number(verified), drafts };
}

/** `timing save 20 63`, from the self-check screen. No time was taken where the last word is `-`. */
export interface Timing {
  readonly mark: string;
  readonly taken: number;
  readonly median: string;
}
export function timingIn([first, mark, taken, median]: readonly string[]): Timing | null {
  if (first !== 'timing' || mark === undefined || median === undefined) return null;
  return { mark, taken: Number(taken), median };
}

/** `check timings-entered 10 of 10`, when the self-check screen has measured the form. */
export const measuredIn = ([mark, line, ...count]: readonly string[]) =>
  mark === 'check' && line === 'timings-entered' ? count.join(' ') : null;

/** `form 3 filled`, from the page that fills the form. */
export const filledIn = ([mark, number, filled]: readonly string[], wanted: number | string) =>
  mark === 'form' && number === `${wanted}` && filled !== undefined ? filled : null;
/** `given 0a1b…`, just before it: a hash of everything that the form holds then. */
export const givenIn = ([mark, hash]: readonly string[]) =>
  mark === 'given' && hash !== undefined ? hash : null;

/** `stands members marital_status 5 0a1b… 2c3d…`, from the page that opens a form again. */
export function standsIn(words: readonly string[]): Stands | null {
  const [mark, page, question, card, all, others] = words;
  if (mark !== 'stands' || page === undefined || question === undefined) return null;
  if (card === undefined || all === undefined || others === undefined) return null;
  return { page, question, card, all, others };
}

/** `check records-draft-1 <ID> 0a1b…`: an unfinished form, by its place in the list. */
export function draftIn([mark, line = '', id, hash]: readonly string[]) {
  const [, number] = /^records-draft-(\d+)$/.exec(line) ?? [];
  if (mark !== 'check' || number === undefined || id === undefined || hash === undefined) {
    return null;
  }
  return { number: Number(number), id, hash };
}

/** `check records-declined <ID> 2, <ID> 1`: how many did not agree in each village, or `none`. */
export function tallyIn([mark, line, ...said]: readonly string[]): Tally | null {
  if (mark !== 'check' || line !== 'records-declined' || said.length === 0) return null;
  const villages = said
    .join(' ')
    .split(', ')
    .map((one) => one.split(' '));
  return new Map(
    villages.flatMap(([id = '', count]) => (count === undefined ? [] : [[id, Number(count)]])),
  );
}
export type Tally = ReadonlyMap<string, number>;

/** `check records-search-hits 1`: where in the database the words of `MARKER` stand. */
export const hitsIn = ([mark, line, hits]: readonly string[]) =>
  mark === 'check' && line === 'records-search-hits' ? Number(hits) : null;

/** The checks that were passed in the newest household: their codes, or `none`. */
export const flagsIn = ([mark, line, ...codes]: readonly string[]) =>
  mark === 'check' && line === 'records-newest-flags' ? codes.join(' ') : null;

/**
 * How many milliseconds the phone's `monkey` was at its script, from before the first step to after
 * the last. Null where it did not come to the end, or a tap went nowhere.
 */
export function ranFor(said: string): number | null {
  const [, took] = /elapsed time=(\d+)ms/.exec(said) ?? [];
  return took === undefined || /Injection Failed|^\*\* /m.test(said) ? null : Number(took);
}

export interface Spot {
  readonly x: number;
  readonly y: number;
}

/**
 * The middle of what has this `testID` in a dump of the screen, or null when it is not in sight.
 * With `within` it is the first one after the beginning of that, where what it holds stands.
 */
export function middleOf(testID: string, dump: string, within?: string): Spot | null {
  const from = within === undefined ? 0 : dump.indexOf(`resource-id="${within}"`);
  if (from === -1) return null;
  const bounds = new RegExp(
    `resource-id="${testID}"[^>]* bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`,
  ).exec(dump.slice(from));
  if (bounds === null) return null;
  const [left = 0, top = 0, right = 0, bottom = 0] = bounds.slice(1).map(Number);
  return { x: Math.round((left + right) / 2), y: Math.round((top + bottom) / 2) };
}
