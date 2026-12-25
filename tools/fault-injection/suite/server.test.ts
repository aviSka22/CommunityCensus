/** What a server does that is away, fails, or takes only a part. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { HOUSEHOLDS_20 } from '../runner/households';
import { TestPhone } from '../runner/phone';
import { register } from '../runner/register';
import { bringBack, takeAway } from '../runner/stack';

test('server-down', async (t) => {
  await t.test('before the upload', async () => {
    const phone = await TestPhone.with(HOUSEHOLDS_20);
    takeAway('stop');
    try {
      assert.equal((await phone.sync()).ending, 'failed');
    } finally {
      await bringBack();
    }
    await phone.mustHold({ saved: 20, onServer: 0 });
    await phone.sendsTheRest({ received: 20 });
  });

  // Killed at its work: what it had stored stays, and of the household at hand nothing is there.
  await t.test('in the middle of a batch', async (t) => {
    const phone = await TestPhone.with(HOUSEHOLDS_20);
    const run = phone.sync();
    const { stored } = await register.holdLedger(phone.app.device.id);
    t.diagnostic(`${stored} of 20 were stored when the server was killed`);
    try {
      takeAway('kill');
      assert.equal((await run).ending, 'failed');
    } finally {
      await register.letGo();
      await bringBack();
    }
    await phone.mustHold({ saved: 20, onServer: stored });
    await phone.sendsTheRest({ already_held: stored, received: 20 - stored });
  });
});

test('server-error-before-commit', async (t) => {
  for (const name of ['fail_before_commit', 'http_500', 'busy'] as const) {
    await t.test(name, async () => {
      const phone = await TestPhone.with(HOUSEHOLDS_20);
      await phone.serverFails({ name, count: 1 });
      const { ending } = await phone.sync();
      assert.equal(ending, name === 'busy' ? 'some_left' : 'failed');
      await phone.mustHold({ saved: 20, onServer: 0 });
      await phone.sendsTheRest({ received: 20 });
    });
  }
});

test('one-bad-item-in-20', async () => {
  const phone = await TestPhone.with(HOUSEHOLDS_20);
  // Damaged between the phone and the server, so that its hash does not fit.
  phone.onTheWay = (body) => {
    const asked = JSON.parse(body) as { items: { payload: string }[] };
    const [bad] = asked.items.slice(11);
    assert.ok(bad);
    bad.payload = Buffer.from('{}').toString('base64');
    return JSON.stringify(asked);
  };
  const { ending, answers } = await phone.sync();
  assert.deepEqual(
    { ending, answers },
    { ending: 'some_left', answers: { received: 19, try_later: 1 } },
  );
  await phone.mustHold({ received: 19, saved: 1, onServer: 19 });
  phone.onTheWay = (body) => body;
  await phone.sendsTheRest({ received: 1 });
});

test('cut-after-7-answers', async () => {
  const phone = await TestPhone.with(HOUSEHOLDS_20);
  await phone.serverFails({ name: 'cut_after_answers', after_answers: 7, count: 1 });
  assert.equal((await phone.sync()).ending, 'failed');
  await phone.mustHold({ saved: 20, onServer: 7 });
  await phone.sendsTheRest({ already_held: 7, received: 13 });
});

test('held-on-credential', async () => {
  const phone = await TestPhone.with(HOUSEHOLDS_20);
  await register.change(phone.app.memberId, 'switched_off');
  const { ending, answers } = await phone.sync();
  assert.deepEqual({ ending, answers }, { ending: 'all_sent', answers: { held: 20 } });
  // The same batch twice: refused in the member's name, then on the credential alone.
  const batches = phone.exchanges.filter(({ path }) => path === '/v1/sync/batch');
  const asked = batches.map(({ headers, status, body }) => ({
    isInName: 'Authorization' in headers,
    isOnCredential: 'X-Upload-Credential' in headers,
    status,
    body,
  }));
  const body = batches[0]?.body;
  assert.deepEqual(asked, [
    { isInName: true, isOnCredential: false, status: 403, body },
    { isInName: false, isOnCredential: true, status: 200, body },
  ]);
  const reasons = (await phone.records()).map((record) => record.hold_reason);
  assert.deepEqual(new Set(reasons), new Set(['member_inactive']));
  await phone.mustHold({ held: 20, onServer: 20 });
});
