/** A saved household is changed, at whatever moment of its sending. */
import assert from 'node:assert/strict';
import test from 'node:test';

import type { RecordStoreError } from '@/services/record-store/store';

import { HOUSEHOLDS_20 } from '../runner/households';
import { batchesIn, TestPhone } from '../runner/phone';

/** One household more is waiting, so that the run is not over with this one. */
const TWO = HOUSEHOLDS_20.slice(0, 2);
const SAID_ANEW = { head_name: 'ಬದಲಾದ ಹೆಸರು' };

/** The server holds what was said first, and the phone did not hear of it. */
test('edit-after-lost-receipt', async () => {
  const phone = await TestPhone.with(TWO);
  const [id = ''] = phone.saved;
  phone.faults.push('cut-before-reply');
  assert.equal((await phone.sync()).ending, 'failed');
  await phone.change(id, SAID_ANEW);

  const { ending, answers } = await phone.sync();
  assert.deepEqual({ ending, answers }, { ending: 'all_sent', answers: { already_held: 2 } });
  const [, second] = batchesIn(phone.exchanges);
  assert.equal(second?.items.find(({ record_id }) => record_id === id)?.rev, 2);
  // Both revisions are on the phone (`mustBeWhole`), and it says that one of them was not sent.
  await phone.mustHold({ received: 2, onServer: 2 });
  const { records, receipts } = await phone.rows();
  const about = records.map(({ state, latest_rev, change_not_sent }) => [
    ...[state, latest_rev, change_not_sent],
  ]);
  assert.deepEqual(about, [
    ['received', 2, 1],
    ['received', 1, 0],
  ]);
  assert.deepEqual(new Set(receipts.map(({ rev }) => rev)), new Set([1]));

  for (let run = 0; run < 3; run += 1) await phone.sync();
  assert.equal(batchesIn(phone.exchanges).length, 2);
});

test('change-while-sending', async (t) => {
  /** Change is pressed while the household is on its way, and pressed again when it is not. */
  async function whileSending(phone: TestPhone) {
    const { engine, store } = phone.app;
    const [id = ''] = phone.saved;
    const press = () =>
      store.openChangeDraft(id).then(
        () => 'opened',
        (error: unknown) => (error as RecordStoreError).trouble,
      );
    let said: Promise<readonly string[]> = Promise.resolve([]);
    phone.onTheWay = (body) => {
      assert.equal(engine.isSending(id), true);
      said = (async () => {
        const first = await press();
        await engine.whenSettled(id);
        return [first, await press()];
      })();
      return body;
    };
    const { ending } = await phone.sync();
    phone.onTheWay = (body) => body;
    return { ending, said: await said };
  }

  await t.test('and a receipt comes', async () => {
    const phone = await TestPhone.with(TWO);
    const { ending, said } = await whileSending(phone);
    assert.deepEqual({ ending, said }, { ending: 'all_sent', said: ['sending', 'not_saved'] });
    await phone.mustHold({ received: 2, onServer: 2 });
  });

  await t.test('and no answer comes', async () => {
    const phone = await TestPhone.with(TWO);
    phone.faults.push('lost-while-sending');
    const { ending, said } = await whileSending(phone);
    assert.deepEqual({ ending, said }, { ending: 'failed', said: ['sending', 'opened'] });
    await phone.app.store.discardChangeDraft(phone.saved[0] ?? '');
    await phone.sendsTheRest({ received: 2 });
  });
});

test('revisions-kept', async () => {
  const phone = await TestPhone.with(TWO);
  const [id = ''] = phone.saved;
  await phone.change(id, SAID_ANEW);
  await phone.change(id, { head_name: 'ಮೂರನೆಯ ಹೆಸರು' });
  await phone.sendsTheRest({ received: 2 });
  const sent = batchesIn(phone.exchanges).flatMap(({ items }) => items);
  assert.deepEqual(
    sent.filter(({ record_id }) => record_id === id).map(({ rev }) => rev),
    [3],
  );
  const { revisions } = await phone.rows();
  const kept = revisions.filter((one) => one['record_id'] === id).map(({ rev }) => rev);
  assert.deepEqual(kept, [1, 2, 3]);
});

test('change-form-open', async () => {
  const phone = await TestPhone.with(HOUSEHOLDS_20.slice(0, 3));
  const [, open = ''] = phone.saved;
  await phone.app.store.openChangeDraft(open);
  assert.deepEqual((await phone.sync()).answers, { received: 2 });
  assert.ok(!batchesIn(phone.exchanges).some(({ ids }) => ids.includes(open)));
  await phone.mustHold({ received: 2, saved: 1, onServer: 2 });
  // Nothing was changed after all, so it goes as it was.
  await phone.app.store.discardChangeDraft(open);
  await phone.sendsTheRest({ received: 1 });
});
