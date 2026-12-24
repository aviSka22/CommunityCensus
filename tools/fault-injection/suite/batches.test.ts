/** How much goes in one request, in how many bytes, and what becomes of it on a bad connection. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { TIME_LIMIT_MS } from '@/network/client';

import { HOUSEHOLDS_20, seededHouseholds } from '../runner/households';
import { answersIn, batchesIn, TestPhone } from '../runner/phone';
import { STACK } from '../runner/stack';
import { throughNetwork, type Exchange } from '../transport-faults';

const SECOND = 1000;
const MINUTE = 60 * SECOND;

const sizes = (phone: TestPhone) => batchesIn(phone.exchanges).map(({ ids }) => ids.length);

/** The server has stored each of them. Its answer comes when the phone has given up. */
test('timeout-halves-batch', async (t) => {
  const phone = await TestPhone.with(seededHouseholds(16, 38));
  for (const size of [20, 10, 5, 2]) {
    // Only for this request: the timers of the phone go by at once, and no half minute is waited.
    t.mock.timers.enable({ apis: ['setTimeout'] });
    phone.faults.push('timeout');
    phone.passed = (what) => {
      if (what === 'unheard') t.mock.timers.tick(TIME_LIMIT_MS);
    };
    assert.equal((await phone.sync()).ending, 'failed');
    t.mock.timers.reset();
    assert.equal(sizes(phone).at(-1), size);
  }
  assert.equal(phone.app.engine.status().batchSize, 1);
  // Those that were in none of the four go first. All the others are at the server already.
  await phone.sendsTheRest({ received: 1, already_held: 37 });
  assert.deepEqual(sizes(phone), [20, 10, 5, 2, 1, 2, 5, 10, 20]);
  assert.equal(phone.app.engine.status().batchSize, 20);
});

/** The same request with its body as it is, or packed. */
async function plainly(exchange: Exchange): Promise<Exchange> {
  const { 'Content-Encoding': _packed, ...headers } = exchange.headers;
  const again: Exchange[] = [];
  const fetch = throughNetwork(STACK.at, { leaving: (one) => again.push(one) });
  await fetch(STACK.url + exchange.path, {
    ...{ method: 'POST', headers, body: exchange.body },
  });
  const [said] = again;
  assert.ok(said);
  return said;
}
/** Each receipt as the server wrote it, byte for byte. */
const receiptsIn = ({ reply }: Exchange) => reply.match(/"receipt":\{[^}]*\}/g) ?? [];

test('gzip-batch', async () => {
  const phone = await TestPhone.with(HOUSEHOLDS_20);
  await phone.sendsTheRest({ received: 20 });
  const [packed] = phone.exchanges;
  assert.ok(packed);
  assert.equal(packed.headers['Content-Encoding'], 'gzip');
  assert.ok(packed.bytes < packed.body.length / 2);
  const plain = await plainly(packed);
  assert.equal(plain.bytes, Buffer.byteLength(plain.body));
  assert.equal(receiptsIn(packed).length, 20);
  assert.deepEqual(receiptsIn(plain), receiptsIn(packed));

  // And where the plain one was there first.
  const other = await TestPhone.with(HOUSEHOLDS_20);
  other.faults.push('lost-while-sending');
  await other.sync();
  const [lost] = other.exchanges;
  assert.ok(lost);
  const first = await plainly(lost);
  assert.ok(answersIn([first]).every(({ answer }) => answer === 'received'));
  await other.sendsTheRest({ already_held: 20 });
  const [, second] = other.exchanges;
  assert.ok(second);
  assert.deepEqual(receiptsIn(second), receiptsIn(first));
});

/** Bytes in a second. A batch of twenty takes about nine seconds, and its answer half of that. */
const LINK = 1000;
const CUT_EVERY = 30 * SECOND;

test('drop-every-30s', async (t) => {
  const phone = await TestPhone.with(seededHouseholds(500, 500));
  const { clock } = phone;
  const cuts = { 'lost-while-sending': 0, 'cut-before-reply': 0 };
  const goesBy = (milliseconds: number) => void clock.pass(milliseconds, () => Promise.resolve());
  phone.network = ({ bytes }) => {
    const begun = clock.elapsed();
    const nextCut = CUT_EVERY - (begun % CUT_EVERY);
    const up = (bytes / LINK) * SECOND;
    // Whatever the server says of twenty households is about as long as what they say.
    const both = up + up / 2;
    if (nextCut > both) {
      goesBy(both);
      return null;
    }
    goesBy(nextCut);
    const how = nextCut <= up ? 'lost-while-sending' : 'cut-before-reply';
    cuts[how] += 1;
    return how;
  };
  await phone.comesToFront();
  for (let left = 500; left > 0; left = phone.app.engine.status().waiting) {
    assert.ok(clock.elapsed() < 120 * MINUTE, `${left} are left after two hours`);
    await phone.pass(MINUTE);
  }
  t.diagnostic(`${JSON.stringify(cuts)}, in ${Math.round(clock.elapsed() / MINUTE)} minutes`);
  assert.ok(Math.min(...Object.values(cuts)) > 0);
  await phone.mustHold({ received: 500, onServer: 500 });
});

/** No server has ever asked for so new an app that this one would not be older. */
test('below-minimum-sends', async () => {
  const build = { build: 0, version: '0.0.1' };
  const phone = await TestPhone.with(HOUSEHOLDS_20, { build });
  await phone.sendsTheRest({ received: 20 });
  const [sent] = phone.exchanges;
  assert.deepEqual([sent?.headers['X-App-Version'], sent?.headers['X-App-Build']], ['0.0.1', '0']);
});
