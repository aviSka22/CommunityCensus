/** Only a receipt that passes every check marks a household as sent. */
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync } from 'node:crypto';
import test from 'node:test';

import type { FailedCheck } from '@/services/sync/receipt-check';

import { HOUSEHOLDS_20 } from '../runner/households';
import { failedReceiptsIn, TestPhone } from '../runner/phone';
import { STACK, type ReceiptKey, type Switch } from '../runner/stack';

/** The server holds all 20, and what it says of them fails in one point only. */
async function isNotBelieved(name: Switch['name'], check: FailedCheck): Promise<void> {
  const phone = await TestPhone.with(HOUSEHOLDS_20);
  await phone.serverFails({ name, count: 1 });
  const { ending, received, failedChecks, answers } = await phone.sync();
  assert.deepEqual(
    { ending, received, failedChecks, answers },
    { ending: 'some_left', received: 0, failedChecks: 20, answers: { received: 20 } },
  );
  await phone.mustHold({ saved: 20, onServer: 20 });
  const { attempts } = await phone.rows();
  assert.deepEqual(new Set(attempts.map((one) => one['last_answer'])), new Set([check]));
  // The check-in of the same run has told the server how many there were, and does so once.
  assert.deepEqual(failedReceiptsIn(phone.exchanges), [20]);
  await phone.sendsTheRest({ already_held: 20 });
  assert.deepEqual(failedReceiptsIn(phone.exchanges), [20]);
}

test('receipt-bad-signature', () => isNotBelieved('corrupt_signature', 'receipt_signature'));
test('receipt-wrong-hash', () => isNotBelieved('wrong_receipt_hash', 'receipt_payload_hash'));
test('receipt-wrong-id', () => isNotBelieved('wrong_receipt_id', 'receipt_record_id'));
test('receipt-unknown-key', () => isNotBelieved('unknown_key', 'receipt_key_id'));
test('receipt-old-epoch', () => isNotBelieved('old_epoch', 'receipt_ledger_epoch'));

/** A key that signs nothing here. */
function anotherKey(): ReceiptKey {
  const { x = '' } = generateKeyPairSync('ed25519').publicKey.export({ format: 'jwk' });
  const bytes = Buffer.from(x, 'base64url');
  return {
    key_id: createHash('sha256').update(bytes).digest('hex').slice(0, 16),
    public_key: bytes.toString('base64'),
  };
}

test('receipt-spare-key', async () => {
  const phone = await TestPhone.with(HOUSEHOLDS_20);
  // The key that this app was built with has gone, and the server signs with the spare.
  await phone.close();
  phone.trusts = [anotherKey(), STACK.receiptKey];
  await phone.start();
  await phone.sendsTheRest({ received: 20 });
});
