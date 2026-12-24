import assert from 'node:assert/strict';
import test from 'node:test';

import { generate, PART } from './generate';

const KINDS = {
  save: { often: 3 },
  wait: { often: 1, with: { minutes: [1, 60], of: PART } },
} as const;

test('the same seed gives the same walk, and another seed another one', () => {
  const walk = generate(7, 200, KINDS);
  assert.deepEqual(generate(7, 200, KINDS), walk);
  assert.notDeepEqual(generate(8, 200, KINDS), walk);
  assert.equal(walk.length, 200);
  // A shorter walk is the beginning of a longer one, so that a failure can be cut down.
  assert.deepEqual(generate(7, 50, KINDS), walk.slice(0, 50));
});

test('a kind comes as often as it says, and draws each time from its own list', () => {
  const steps = generate(1, 10_000, KINDS);
  const waits = steps.filter((step) => step.kind === 'wait');
  assert.ok(waits.length > 2300 && waits.length < 2700, String(waits.length));
  const long = waits.filter(({ minutes }) => minutes === 60).length;
  assert.ok(long > waits.length * 0.45 && long < waits.length * 0.55, String(long));
  assert.ok(waits.every(({ minutes }) => minutes === 1 || minutes === 60));

  const parts = waits.map(({ of }) => of);
  assert.ok(Math.min(...parts) >= 0 && Math.min(...parts) < 0.01);
  assert.ok(Math.max(...parts) < 1 && Math.max(...parts) > 0.99);
  assert.deepEqual(Object.keys(steps.find((step) => step.kind === 'save') ?? {}), ['kind']);
});
