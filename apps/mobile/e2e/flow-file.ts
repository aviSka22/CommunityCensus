/**
 * A flow of Maestro as data, for the tests that look into one or play it. The flows are YAML, and
 * Prettier, which checks how they are written, reads that already.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { parsers } from 'prettier/plugins/yaml';

/** One step: a command by itself, or with what it is told. */
export type Step = string | Readonly<Record<string, unknown>>;

/** A piece of the file, as Prettier reads it. */
interface Piece {
  readonly type: string;
  readonly value?: string;
  readonly children?: readonly (Piece | null)[];
}

const inside = (piece: Piece | null | undefined) => valueOf(piece?.children?.[0]);

function plain(word: string): unknown {
  if (word === 'true' || word === 'false') return word === 'true';
  return /^\d+$/.test(word) ? Number(word) : word;
}

function valueOf(piece: Piece | null | undefined): unknown {
  switch (piece?.type) {
    case undefined:
    case 'null':
      return null;
    case 'plain':
      return plain(piece.value ?? '');
    case 'quoteSingle':
    case 'quoteDouble':
      return piece.value;
    case 'mapping':
    case 'flowMapping':
      return Object.fromEntries(
        (piece.children ?? []).map((item) => [
          inside(item?.children?.[0]),
          inside(item?.children?.[1]),
        ]),
      );
    case 'sequence':
      return (piece.children ?? []).map(inside);
    case 'flowSequence':
      // What stands between its brackets is a pair or the thing itself.
      return (piece.children ?? []).map((item) =>
        item?.type === 'flowSequenceItem' ? inside(item) : valueOf(item),
      );
    default:
      throw new Error(`A flow holds ${piece?.type}, which nothing here reads.`);
  }
}

/** The steps that stand under the head of the file. */
export async function stepsIn(file: string): Promise<readonly Step[]> {
  const text = readFileSync(file, 'utf8');
  const root = (await parsers.yaml.parse(text, {} as never)) as Piece;
  const [, steps] = (root.children ?? []).map((part) =>
    inside(part?.children?.find((one) => one?.type === 'documentBody')),
  );
  if (!Array.isArray(steps)) throw new Error(`${file} has no steps.`);
  return steps as Step[];
}

/** Another flow that a step runs, and what it is given there. */
export interface Call {
  readonly file: string;
  readonly env: Readonly<Record<string, unknown>>;
}
/** Null for a step that is something else, or runs commands of its own. */
export function callOf(step: Step, from: string): Call | null {
  const told = typeof step === 'string' ? undefined : step['runFlow'];
  if (told === undefined) return null;
  const { file, env = {} } = (typeof told === 'string' ? { file: told } : told) as Partial<Call>;
  return file === undefined ? null : { file: path.resolve(path.dirname(from), file), env };
}

/** The steps and those within them: what `repeat` repeats, and what `runFlow` runs on a condition. */
export const everyStep = (steps: readonly Step[]): Step[] =>
  steps.flatMap((step) => {
    const within = Object.values(typeof step === 'string' ? {} : step).flatMap(
      (told) => (told as { readonly commands?: readonly Step[] } | null)?.commands ?? [],
    );
    return [step, ...everyStep(within)];
  });

/** The names in `${…}`. */
export const namesIn = (value: unknown): string[] =>
  [...JSON.stringify(value).matchAll(/\$\{(\w+)\}/g)].map(([, name = '']) => name);
