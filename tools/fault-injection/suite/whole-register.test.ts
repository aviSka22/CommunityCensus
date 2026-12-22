/** After all the others, whose files come first by their names. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { register } from '../runner/register';

test('whole-register', async () => {
  assert.deepEqual(await register.verify(), { broken_at: null, wrong: [] });
});
