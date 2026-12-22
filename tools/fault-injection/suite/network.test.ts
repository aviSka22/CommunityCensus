/** What a weak network does to an upload. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { HOUSEHOLDS_20, seededHouseholds } from '../runner/households';
import { answersIn, counted, TestPhone } from '../runner/phone';

test('network-drop-during-upload', async (t) => {
  for (const fault of ['no-connection', 'lost-while-sending'] as const) {
    await t.test(fault, async () => {
      const phone = await TestPhone.with(HOUSEHOLDS_20);
      phone.faults.push(fault);
      assert.equal((await phone.sync()).ending, 'failed');
      await phone.mustHold({ saved: 20, onServer: 0 });
      await phone.sendsTheRest({ received: 20 });
    });
  }

  await t.test('in the second of three batches', async () => {
    const phone = await TestPhone.with(seededHouseholds(1, 45));
    phone.faults.push(null, 'lost-while-sending');
    const { ending, answers } = await phone.sync();
    assert.deepEqual({ ending, answers }, { ending: 'failed', answers: { received: 20 } });
    await phone.mustHold({ received: 20, saved: 25, onServer: 20 });
    await phone.sendsTheRest({ received: 25 });
  });
});

/** The server holds all 20 and has signed for them, and the phone does not know it. */
test('reply-lost-after-commit', { concurrency: true }, async (t) => {
  const staysSaved = async (phone: TestPhone) => {
    assert.equal((await phone.sync()).ending, 'failed');
    await phone.mustHold({ saved: 20, onServer: 20 });
    await phone.sendsTheRest({ already_held: 20 });
  };
  const ways = (['cut-before-reply', 'partial-reply', 'timeout'] as const).map((fault) =>
    t.test(fault, async () => {
      const phone = await TestPhone.with(HOUSEHOLDS_20);
      phone.faults.push(fault);
      await staysSaved(phone);
    }),
  );
  ways.push(
    t.test('dropped by the server', async () => {
      const phone = await TestPhone.with(HOUSEHOLDS_20);
      await phone.serverFails({ name: 'drop_reply_after_commit', count: 1 });
      await staysSaved(phone);
    }),
  );
  await Promise.all(ways);
});

test('same-batch-twice', async (t) => {
  await t.test('one after the other', async () => {
    const phone = await TestPhone.with(HOUSEHOLDS_20);
    await phone.sendsTheRest({ received: 20 });
    const [first] = phone.exchanges;
    assert.ok(first);
    const again = await phone.sendAgain(first);
    assert.deepEqual(counted(again), { already_held: 20 });
    const receipts = answersIn([first]).map(({ receipt }) => receipt);
    assert.deepEqual(
      again.map(({ receipt }) => receipt),
      receipts,
    );
    await phone.mustHold({ received: 20, onServer: 20 });
  });

  // A phone that gave up on a slow reply asks again while the server is still at work.
  await t.test('both at the same moment', async () => {
    const phone = await TestPhone.with(HOUSEHOLDS_20);
    phone.faults.push('lost-while-sending');
    await phone.sync();
    const [asked] = phone.exchanges;
    assert.ok(asked);
    const [one, other] = await Promise.all([phone.sendAgain(asked), phone.sendAgain(asked)]);
    assert.deepEqual(counted([...one, ...other]), { received: 20, already_held: 20 });
    assert.deepEqual(
      one.map(({ receipt }) => receipt),
      other.map(({ receipt }) => receipt),
    );
    await phone.mustHold({ saved: 20, onServer: 20 });
    await phone.sendsTheRest({ already_held: 20 });
  });
});
