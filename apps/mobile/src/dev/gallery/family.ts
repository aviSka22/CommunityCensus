import type { Language, TextKey } from '@/i18n';

import families from './families.json';

/** Made by `tools/synthetic/generate --seed 4 --count 3`. No such people exist. */
interface Person {
  readonly relation: string;
  readonly age: number;
  readonly en: string;
  readonly kn: string;
}

const RELATION: Readonly<Record<string, TextKey>> = {
  head: 'gallery.relation_head',
  spouse: 'gallery.relation_spouse',
  child: 'gallery.relation_child',
};

export const relationOf = ({ relation }: Person): TextKey =>
  RELATION[relation] ?? 'glossary.family_member';

export const people: readonly Person[] = families.flatMap(({ members }) => members);
export const heads: readonly Person[] = families.flatMap(({ members }) => members.slice(0, 1));
export const nameOf = (person: Person | undefined, language: Language) => person?.[language] ?? '';

/** Codes made up here, one for each sample family. */
export const referenceOf = (at: number) => `KA-${1001 + at}`;
