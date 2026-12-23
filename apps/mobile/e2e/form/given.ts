/**
 * What the flows of the form fill in and look for, from the files of the repository, whose folder
 * is `root`. Nothing of the app is read: the driver runs without it.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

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

export const twentyIn = (root: string) =>
  reader(root)('tools/synthetic/phase1-households-20.json') as readonly Household[];
/** `family-of-five` and the others beside it (`tools/synthetic/families.py`). */
export const familyIn = (root: string, name: string) =>
  reader(root)(`tools/synthetic/${name}.json`) as Household;

export function textsIn(root: string): Texts {
  const read = reader(root);
  const texts = {
    kn: read('apps/mobile/src/i18n/kn.json'),
    en: read('apps/mobile/src/i18n/en.json'),
  } as Readonly<Record<keyof InBoth, Readonly<Record<string, string>>>>;
  const { questions } = read('data/reference/forms/form-v0001.json') as {
    readonly questions: readonly { readonly code: string; readonly label: InBoth }[];
  };
  const places = read('apps/mobile/src/services/places/fixed-places.json') as readonly ({
    readonly id: string;
  } & InBoth)[];
  /** Without its text a flow would look for the word "undefined". */
  const there = (what: string, found: string | undefined): string => {
    if (found === undefined) throw new Error(`there is no ${what}`);
    return found;
  };
  return {
    text: (key, language) => there(key, texts[language][key]),
    label: (code, language) =>
      there(code, questions.find((one) => one.code === code)?.label[language]),
    nameOf(id) {
      const place = places.find((one) => one.id === id);
      return there(id, place && `${place.en}|${place.kn}`);
    },
  };
}
