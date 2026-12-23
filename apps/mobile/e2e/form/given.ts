/**
 * What the flows of the form fill in and look for, from the files of the repository, whose folder
 * is `root`. Nothing of the app is read: the driver runs without it.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import type { Texts } from './enrol.ts';
import type { Household } from './household.ts';

interface InBoth {
  readonly kn: string;
  readonly en: string;
}

/**
 * What the flow `decline` types before the family says No. No fixture has either. The self-check
 * screen looks for the same two (`src/dev/self-check/search.ts`), and no address or log names them.
 */
export const MARKER = { name: 'Quercus Marker', mobile: '0707070707' } as const;

const reader = (root: string) => (file: string) =>
  JSON.parse(readFileSync(path.join(root, file), 'utf8')) as unknown;

type Twenty = readonly [Household, Household, ...Household[]];
export const twentyIn = (root: string) =>
  reader(root)('tools/synthetic/phase1-households-20.json') as Twenty;
/** `family-of-five` and the others beside it (`tools/synthetic/families.py`). */
export const familyIn = (root: string, name: string) =>
  reader(root)(`tools/synthetic/${name}.json`) as Household;

/** The two names of a place of the list that `build-bundle` gave to the app of this checkout. */
function namesIn(root: string): (id: string) => InBoth | undefined {
  const file = path.join(root, 'apps/mobile/assets/places/places.db');
  const list = new DatabaseSync(file, { readOnly: true });
  const find = list.prepare(
    "SELECT name_kn AS kn, name_en AS en FROM place WHERE id = unhex(?, '-')",
  );
  return (id) => find.get(id) as InBoth | undefined;
}

export function textsIn(root: string): Texts {
  const read = reader(root);
  const texts = {
    kn: read('apps/mobile/src/i18n/kn.json'),
    en: read('apps/mobile/src/i18n/en.json'),
  } as Readonly<Record<keyof InBoth, Readonly<Record<string, string>>>>;
  const { questions } = read('data/reference/forms/form-v0001.json') as {
    readonly questions: readonly { readonly code: string; readonly label: InBoth }[];
  };
  const placeOf = namesIn(root);
  /** Without its text a flow would look for the word "undefined". */
  const there = <Found>(what: string, found: Found | undefined): Found => {
    if (found === undefined) throw new Error(`there is no ${what}`);
    return found;
  };
  return {
    text: (key, language) => there(key, texts[language][key]),
    label: (code, language) =>
      there(code, questions.find((one) => one.code === code)?.label[language]),
    nameOf(id) {
      const { en, kn } = there(id, placeOf(id));
      return `${en}|${kn}`;
    },
    typedFor: (id, language) => there(id, placeOf(id))[language],
  };
}
