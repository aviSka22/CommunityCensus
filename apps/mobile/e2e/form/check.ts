/** What each flow of this driver is given, and what several of them ask of the phone. */
import path from 'node:path';

import { familyIn, fiveIn, householdIn, textsIn, twentyIn } from './given.ts';
import type { Flow } from './household.ts';
import type { Held } from './kills.ts';
import { withApp, type Stored } from './phone.ts';

export const ROOT = path.join(import.meta.dirname, '../../../..');
export const HOUSEHOLDS = twentyIn(ROOT);
export const FIVE = {
  kn: familyIn(ROOT, 'family-of-five'),
  en: familyIn(ROOT, 'family-of-five-en'),
};
export const householdNumber = (number: number) => householdIn(ROOT, number);
export const fiveNumber = (number: number) => fiveIn(ROOT, number);
export const TEXTS = textsIn(ROOT);

/** The simulator of this name, and the households that its app holds before the first flow. */
export interface IPhone {
  readonly name: string;
  readonly held: number;
}
export interface Run {
  readonly appId: string;
  readonly iphone: IPhone | null;
  /** These flows of this folder one after another. Throws when one fails. */
  readonly maestro: (flows: readonly Flow[]) => void;
}
/** What it found, in a few words. Throws when something is wrong. */
export type Check = (run: Run) => Promise<string>;

export function mustHold(count: number, { records, verified, drafts }: Held) {
  if (records === count && verified === count && drafts === 'none') return;
  throw new Error(`${records} held, ${verified} verified, drafts: ${drafts}; not ${count}`);
}

/** An unfinished form: its ID, and a hash of all that was given in it. */
export type Unfinished = readonly [id: string, hash: string];
/** These and no others, the newest first, each as it was. */
export function mustStand(wanted: readonly Unfinished[], { unfinished }: Stored) {
  const [found, asked] = [[...unfinished], wanted].map(
    (all) => all.map((one) => one.join(' ')).join(', ') || 'none',
  );
  if (found !== asked) throw new Error(`unfinished: ${found}; not ${asked}`);
}

/** With a log of its own: what Maestro made the app write before is no answer to this. */
export const heldNow = (appId: string) => withApp(appId, (app) => app.held());
export const storedNow = (appId: string) => withApp(appId, (app) => app.stored());
