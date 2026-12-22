/** A household is taken for the whole census, whichever version of the form it was collected on. */
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import test from 'node:test';

import { HOUSEHOLDS_20 } from '../runner/households';
import { TestPhone } from '../runner/phone';
import { register } from '../runner/register';

test('old-form-version', async () => {
  const phone = await TestPhone.with([]);
  const { in_use: inUse, withdrawn } = await register.addForms();
  // A phone that was offline for weeks, one that is up to date, and one that heard too late.
  await phone.save(HOUSEHOLDS_20.slice(0, 5), 1);
  await phone.save(HOUSEHOLDS_20.slice(5, 10), inUse);
  await phone.save(HOUSEHOLDS_20.slice(10, 15), withdrawn);
  await phone.sendsTheRest({ received: 15 });
});

test('unknown-form-version', async (t) => {
  const phone = await TestPhone.with(HOUSEHOLDS_20.slice(0, 3));
  await t.test('one that was never loaded', async () => {
    await phone.save(HOUSEHOLDS_20.slice(3, 5), 999);
    const { ending, answers } = await phone.sync();
    assert.deepEqual(
      { ending, answers },
      { ending: 'all_sent', answers: { received: 3, held: 2 } },
    );
    await phone.mustHold({ received: 3, held: 2, onServer: 5 });
    const reasons = (await phone.records()).map((record) => record.hold_reason);
    assert.deepEqual(new Set(reasons), new Set([null, 'unreadable']));
  });

  // The app names one in every record, so this one is written here and goes past the sender.
  await t.test('none at all', async () => {
    const [sent] = phone.exchanges;
    assert.ok(sent);
    const [household] = (JSON.parse(sent.body) as { items: { payload: string }[] }).items;
    assert.ok(household);
    const record = JSON.parse(Buffer.from(household.payload, 'base64').toString()) as {
      form_version?: number;
      record_id: string;
    };
    delete record.form_version;
    record.record_id = randomUUID();
    const payload = Buffer.from(JSON.stringify(record));
    const hash = createHash('sha256').update(payload).digest('hex');
    const item = {
      record_id: record.record_id,
      rev: 1,
      payload: payload.toString('base64'),
      payload_hash: hash,
    };
    const [said] = await phone.sendAgain({ ...sent, body: JSON.stringify({ items: [item] }) });
    assert.deepEqual([said?.answer, said?.reason], ['held', 'unreadable']);
    assert.equal(said?.receipt?.payload_hash, hash);
  });
});
