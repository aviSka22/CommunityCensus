/** @jest-environment node */
import { performance } from 'node:perf_hooks';

import { checkAll } from './checks';
import { TODAY, TWELVE, VERSION_1 } from './testing';
import { buildView } from './view';

const LIMIT_MS = 20;

it('draws and checks a family of twelve in under 20 ms (median of 100)', () => {
  const taken = Array.from({ length: 100 }, () => {
    const start = performance.now();
    buildView(VERSION_1, TWELVE, TODAY);
    checkAll(VERSION_1, TWELVE, TODAY, () => false);
    return performance.now() - start;
  }).sort((a, b) => a - b);
  const median = ((taken[49] ?? Infinity) + (taken[50] ?? Infinity)) / 2;
  // The measured value is in the output, so that a slow creep shows before the limit is met.
  process.stdout.write(`form engine, family of 12: median ${median.toFixed(3)} ms of 100\n`);
  expect(median).toBeLessThan(LIMIT_MS);
});
