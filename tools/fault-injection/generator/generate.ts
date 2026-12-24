/**
 * Walks for a phone, as data: what happens to it, step after step. The same seed, length and kinds
 * give the same walk on every machine, so its seed is all that a failure has to say.
 *
 * It imports nothing and knows no phone. Whoever takes the steps brings the kinds that they know.
 */

/**
 * A number from 0 up to 1. Of what it is a part, such as the households that are there by then, is
 * known only when the step is taken.
 */
export const PART = 'part';

export interface Kind {
  /** A kind with 2 comes twice as often as one with 1. */
  readonly often: number;
  /** What a step of this kind says beside its name, drawn anew for each: one of a list, or a part. */
  readonly with?: Readonly<Record<string, readonly unknown[] | typeof PART>>;
}
export type Kinds = Readonly<Record<string, Kind>>;

type Said<Of> = Of extends { readonly with: infer With }
  ? { readonly [What in keyof With]: With[What] extends readonly (infer One)[] ? One : number }
  : unknown;
export type Step<K extends Kinds, Name extends keyof K = keyof K> = {
  readonly [Each in Name]: { readonly kind: Each } & Said<K[Each]>;
}[Name];

/** As if by chance (mulberry32), from 0 up to 1. */
function numbersFrom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

export function generate<const K extends Kinds>(
  seed: number,
  length: number,
  kinds: K,
): readonly Step<K>[] {
  const next = numbersFrom(seed);
  const oneOf = <T>(from: readonly T[]) => from[Math.floor(next() * from.length)] as T;
  const names = Object.entries(kinds).flatMap(([name, { often }]) =>
    Array<string>(often).fill(name),
  );
  return Array.from({ length }, () => {
    const kind = oneOf(names);
    const says = Object.entries(kinds[kind]?.with ?? {}).map(([what, from]) => [
      what,
      from === PART ? next() : oneOf(from as readonly unknown[]),
    ]);
    return { ...(Object.fromEntries(says) as object), kind } as Step<K>;
  });
}
