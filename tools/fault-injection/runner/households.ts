/** Synthetic households that answer the first form, from the one generator (tools/synthetic). */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Answers, Place, YesOrNo } from '@/services/record-store/types';

const TOOLS = join(import.meta.dirname, '../../synthetic');

export interface Household {
  readonly at_home: YesOrNo;
  readonly place: Place;
  readonly answers: Answers;
}

/** The fixture `phase1-households-20`: a full batch. */
export const HOUSEHOLDS_20 = JSON.parse(
  readFileSync(join(TOOLS, 'phase1-households-20.json'), 'utf8'),
) as readonly Household[];

/** The same seed gives the same families. */
export const seededHouseholds = (seed: number, count: number): readonly Household[] =>
  JSON.parse(
    execFileSync(
      join(TOOLS, 'phase1-households'),
      ['--seed', String(seed), '--count', String(count)],
      { encoding: 'utf8', maxBuffer: 1e9 },
    ),
  ) as Household[];
