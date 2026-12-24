/** Households go whatever becomes of a sign-in, and each on that of the member who saved it. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { HOUSEHOLDS_20, seededHouseholds } from '../runner/households';
import { answersIn, batchesIn, counted, TestPhone } from '../runner/phone';
import { register } from '../runner/register';
import { serverLog } from '../runner/stack';

const SECOND = 1000;

/** On what each request for households went, and how many it carried. */
const sentOn = (phone: TestPhone, from = 0) =>
  batchesIn(phone.exchanges.slice(from)).map(({ on, ids }) => [on, ids.length]);

test('expired-sends-on-credential', async (t) => {
  const cases = [
    ['session_over', 'session_expired', 'no_live_sign_in'],
    ['switched_off', 'member_switched_off', 'member_inactive'],
    ['frozen', 'frozen', 'member_inactive'],
  ] as const;
  for (const [change, word, reason] of cases) {
    await t.test(word, async () => {
      const phone = await TestPhone.with(HOUSEHOLDS_20);
      const { memberId, engine } = phone.app;
      const pauses: unknown[] = [];
      engine.subscribe((event) => {
        if (event?.kind === 'paused') pauses.push(event);
      });
      await register.change(memberId, change);
      const { ending, answers } = await phone.sync();
      assert.deepEqual({ ending, answers }, { ending: 'all_sent', answers: { held: 20 } });
      assert.deepEqual(sentOn(phone), [
        ['session', 20],
        ['credential', 20],
      ]);
      await phone.mustHold({ held: 20, onServer: 20 });
      const reasons = (await phone.records()).map((record) => record.hold_reason);
      assert.deepEqual(new Set(reasons), new Set([reason]));

      // Collecting goes on, and what is saved goes on the credential without another question.
      assert.equal(engine.status().sessionOver, word);
      const soFar = phone.exchanges.length;
      await phone.save(seededHouseholds(2, 3));
      await phone.sync();
      assert.deepEqual(sentOn(phone, soFar), [['credential', 3]]);
      await phone.mustHold({ held: 23, onServer: 23 });
      assert.deepEqual(pauses, []);

      await register.change(memberId, 'active');
      await phone.signInAs(memberId);
      const signedIn = phone.exchanges.length;
      await phone.save(seededHouseholds(3, 1));
      await phone.sync();
      assert.deepEqual(sentOn(phone, signedIn), [['session', 1]]);
      assert.equal(engine.status().sessionOver, null);
      await phone.mustHold({ held: 23, received: 1, onServer: 24 });
    });
  }
});

test('single-renewal', async () => {
  const phone = await TestPhone.with(HOUSEHOLDS_20.slice(0, 10));
  const { memberId, transport } = phone.app;
  const { revisions } = await phone.rows();
  const items = revisions.map(({ record_id, rev, hash, bytes }) => ({
    record_id: record_id as string,
    rev: rev as number,
    payload_hash: hash as string,
    payload: Buffer.from(bytes as Uint8Array).toString('base64'),
  }));
  // Two minutes before the end of the token that the sign-in gave.
  phone.clock.set(phone.clock.now().getTime() + (phone.tokenLasts - 120) * SECOND);
  await Promise.all(items.map((item) => transport.send(memberId, 'session', [item])));
  const renewals = phone.exchanges.filter(({ path }) => path === '/v1/signin/refresh');
  assert.equal(renewals.length, 1);
  assert.equal(phone.exchanges[0], renewals[0]);
  assert.deepEqual(counted(answersIn(phone.exchanges)), { received: 10 });
  const tokens = phone.exchanges.slice(1).map(({ headers }) => headers['Authorization']);
  assert.equal(new Set(tokens).size, 1);
  await phone.sendsTheRest({ already_held: 10 });
  assert.equal(phone.exchanges.filter(({ path }) => path === '/v1/signin/refresh').length, 1);
});

test('shared-phone', async (t) => {
  const said: unknown[] = [];
  for (const how of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    t.mock.method(console, how, (...words: unknown[]) => void said.push(words));
  }
  const phone = await TestPhone.with(HOUSEHOLDS_20.slice(0, 5));
  const anna = phone.app.memberId;
  const annas = phone.saved;
  phone.app.engine.subscribe((event) => said.push(event, phone.app.engine.status()));

  // Nobody signs out in this build (S19). Whoever signs in next takes the phone over.
  await phone.signInAs();
  assert.deepEqual(await phone.app.store.listRecords(), []);
  assert.equal(phone.app.engine.status().waiting, 0);
  await phone.save(HOUSEHOLDS_20.slice(5, 7));
  await phone.sync();
  assert.deepEqual(sentOn(phone), [
    ['session', 2],
    ['credential', 5],
  ]);
  await phone.mustHold({ received: 2, onServer: 2 });
  await phone.mustHold({ held: 5, onServer: 5 }, anna);
  const reasons = (await phone.records(anna)).map((record) => record.hold_reason);
  assert.deepEqual(new Set(reasons), new Set(['no_live_sign_in']));

  const heard = JSON.stringify(said);
  for (const id of annas) assert.ok(!heard.includes(id), 'the second member is told of them');
  const log = serverLog();
  assert.ok(annas.every((id) => log.includes(id)));
  for (const { answers } of HOUSEHOLDS_20.slice(0, 5)) {
    for (const name of [answers['head_name'], answers['mobile']]) {
      assert.ok(typeof name === 'string' && name.length > 0);
      assert.ok(!heard.includes(name) && !log.includes(name));
    }
  }
});
