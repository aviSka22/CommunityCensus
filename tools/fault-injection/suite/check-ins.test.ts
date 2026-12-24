/**
 * The households go first, and a check-in comes only at its moments (PA-33). What it asks for is
 * S17's: here it only writes down why it came, and after how many requests.
 */
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import test from 'node:test';

import type { Receipt } from '@/services/record-store/types';
import type { AfterBatches } from '@/services/sync/engine';
import { signedText } from '@/services/sync/receipt-check';

import { seededHouseholds } from '../runner/households';
import { batchesIn, TestPhone, type Answered } from '../runner/phone';
import { STACK, type ReceiptKey } from '../runner/stack';

const MINUTE = 60_000;

/** The phone gives the app its one moment in the background. */
const inBackground = (phone: TestPhone) =>
  phone.app.triggers.inBackground(new AbortController().signal);

async function awayFor(phone: TestPhone, minutes: number): Promise<void> {
  await phone.leave();
  await phone.pass(minutes * MINUTE);
}

test('household-first', async (t) => {
  const checkIns: number[] = [];
  const checkIn: AfterBatches = () => {
    checkIns.push(phone.exchanges.length);
    return Promise.resolve();
  };
  const phone = await TestPhone.with([], { checkIn });
  await phone.comesToFront();
  /** What brings the household that waits, and whether a check-in is due with it. */
  const ways: readonly (readonly [string, () => Promise<unknown>, boolean])[] = [
    ['sync now', () => phone.app.triggers.syncNow(), true],
    ['a push', () => phone.app.triggers.onPush(), true],
    ['another network', () => phone.networkChanges(), false],
    ['back after six minutes', () => awayFor(phone, 6).then(() => phone.comesToFront()), true],
    ['back after two', () => awayFor(phone, 2).then(() => phone.comesToFront()), false],
  ];
  const households = seededHouseholds(17, 20);
  let runs = 0;
  for (const household of households) {
    const [what, comes, isDue] = ways[runs % ways.length] ?? ways[0]!;
    // It is saved where there is no network, so that no other run brings it.
    phone.network = () => 'no-connection';
    await phone.save([household]);
    await phone.quiet();
    phone.network = () => null;
    const soFar = phone.exchanges.length;
    checkIns.length = 0;
    await comes();
    await phone.quiet();
    const requests = phone.exchanges.slice(soFar);
    assert.deepEqual(
      batchesIn(requests).map(({ ids }) => ids.length),
      [1],
      what,
    );
    assert.equal(requests.length, 1, what);
    assert.deepEqual(checkIns, isDue ? [soFar + 1] : [], what);
    runs += 1;
  }
  t.diagnostic(`the households went first in ${runs} of ${households.length} runs`);
  await phone.mustHold({ received: 20, onServer: 20 });
});

/** The spare of the two keys that this phone trusts. Only this test has its private half. */
function newKey() {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const bytes = Buffer.from(publicKey.export({ format: 'jwk' }).x ?? '', 'base64url');
  const key: ReceiptKey = {
    key_id: createHash('sha256').update(bytes).digest('hex').slice(0, 16),
    public_key: bytes.toString('base64'),
  };
  /** As a server would sign that has been put back to an earlier day, and counts anew. */
  const ofNewerLedger = (reply: string): string => {
    const body = JSON.parse(reply) as { items?: Answered[] };
    const items = body.items?.map((item) => {
      if (item.receipt === undefined) return item;
      const { ledger_epoch: epoch } = item.receipt;
      const said: Receipt = { ...item.receipt, ledger_epoch: epoch + 1, key_id: key.key_id };
      const signature = sign(null, Buffer.from(signedText(said)), privateKey).toString('base64');
      return { ...item, receipt: { ...said, signature } };
    });
    return JSON.stringify({ ...body, items });
  };
  return { key, ofNewerLedger };
}
const asItIs = (reply: string) => reply;

test('checkin-moments', async () => {
  const { key, ofNewerLedger } = newKey();
  const moments: string[] = [];
  const checkIn: AfterBatches = ({ moment }) => {
    moments.push(moment);
    // After S17's, the phone and the server speak of the same ledger again.
    phone.onTheWayBack = asItIs;
    return Promise.resolve();
  };
  const trusts = [STACK.receiptKey, key];
  const phone = await TestPhone.with([], { checkIn, trusts });
  await phone.comesToFront();
  const [household] = seededHouseholds(18, 1);
  assert.ok(household);

  const events: readonly (readonly [string, () => Promise<unknown>])[] = [
    ['back after two minutes', () => awayFor(phone, 2).then(() => phone.comesToFront())],
    ['back after six', () => awayFor(phone, 6).then(() => phone.comesToFront())],
    ['Sync now', () => phone.app.triggers.syncNow()],
    [
      'a receipt of a newer ledger',
      () => {
        phone.onTheWayBack = ofNewerLedger;
        return phone.save([household]);
      },
    ],
    ['a push', () => phone.app.triggers.onPush()],
    ['the background, a day later', () => awayFor(phone, 24 * 60).then(() => inBackground(phone))],
    ['the background, once more on that day', () => inBackground(phone)],
  ];
  const seen: Record<string, readonly string[]> = {};
  let requests = 0;
  for (const [what, happens] of events) {
    moments.length = 0;
    const soFar = phone.exchanges.length;
    await happens();
    await phone.quiet();
    requests = phone.exchanges.length - soFar;
    seen[what] = [...moments];
  }
  assert.deepEqual(seen, {
    'back after two minutes': [],
    'back after six': ['opened'],
    'Sync now': ['sync_now'],
    'a receipt of a newer ledger': ['newer_epoch'],
    'a push': ['push'],
    'the background, a day later': ['daily'],
    'the background, once more on that day': [],
  });
  assert.equal(requests, 0);
  await phone.mustHold({ received: 1, onServer: 1 });
});

test('epoch-ahead-once', async () => {
  const { key, ofNewerLedger } = newKey();
  const moments: string[] = [];
  const checkIn: AfterBatches = ({ moment }) => {
    moments.push(moment);
    return Promise.resolve();
  };
  const trusts = [STACK.receiptKey, key];
  const phone = await TestPhone.with(seededHouseholds(19, 1), { checkIn, trusts });
  phone.onTheWayBack = ofNewerLedger;
  const run = await inBackground(phone);
  assert.deepEqual(
    { ending: run?.ending, failedChecks: run?.failedChecks },
    { ending: 'some_left', failedChecks: 1 },
  );
  assert.deepEqual(moments, ['newer_epoch']);
  assert.deepEqual(
    batchesIn(phone.exchanges).map(({ ids }) => ids),
    [phone.saved, phone.saved],
  );
  assert.equal(phone.exchanges.length, 2);
  const { attempts, status } = await phone.rows();
  assert.equal(attempts[0]?.['consecutive_failures'], 1);
  assert.equal(status['failed_receipts'], '1');
  await phone.mustHold({ saved: 1, onServer: 1 });
  phone.onTheWayBack = asItIs;
  await phone.sendsTheRest({ already_held: 1 });
});
