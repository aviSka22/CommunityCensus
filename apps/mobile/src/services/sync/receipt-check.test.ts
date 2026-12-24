/** @jest-environment node */
import type { Receipt } from '@/services/record-store/types';

import { trustedKeys } from './keys';
import { checkReceipt, signedText, type HeldHere } from './receipt-check';

import reference from '../../../../../data/reference/receipt/vectors.json';

const { trusted_keys: keys, phone_holds: holds, vectors } = reference;
const HERE: HeldHere = {
  recordId: holds.record_id,
  revisions: holds.revisions.map(({ rev, payload_hash: hash }) => ({ rev, hash })),
  ledgerEpoch: 1,
  floors: {},
  keys: trustedKeys(keys),
};
const vector = (name: string): Receipt => {
  const found = vectors.find((one) => one.name === name);
  if (found === undefined) throw new Error(`There is no vector ${name}.`);
  return found.receipt;
};
const good = vector('first-revision');

describe('the receipts of data/reference/receipt', () => {
  it.each(vectors.map((one) => [one.name, one] as const))(
    '%s: the same text as the server signs, and the same verdict',
    (_name, { receipt, signed_text, fails }) => {
      expect(signedText(receipt)).toBe(signed_text);
      // The epoch is the phone's own business, so here it goes by the one of the receipt.
      const said = checkReceipt(receipt, { ...HERE, ledgerEpoch: receipt.ledger_epoch });
      expect(said).toEqual(fails === null ? receipt : `receipt_${fails}`);
    },
  );

  it('are right and wrong ones, and one of them is signed with the spare', () => {
    expect(vectors.filter(({ fails }) => fails === null)).toHaveLength(5);
    expect(new Set(vectors.map(({ fails }) => fails))).toEqual(
      new Set([null, 'record_id', 'payload_hash', 'rev', 'key_id', 'signature']),
    );
    expect(vector('spare-key').key_id).toBe(keys[1]?.key_id);
  });
});

describe('the checks of a receipt', () => {
  it('stop at the first that fails, in the order of the plan', () => {
    const right = vector('later-epoch');
    // Wrong in everything. One field after the other is put right, and the next check speaks.
    let receipt: Receipt = {
      ...right,
      record_id: 'another',
      payload_hash: 'another',
      rev: 9,
      key_id: 'another',
      signature: good.signature,
    };
    const said = [checkReceipt(receipt, HERE)];
    for (const field of ['record_id', 'payload_hash', 'rev', 'key_id', 'signature'] as const) {
      receipt = { ...receipt, [field]: right[field] };
      said.push(checkReceipt(receipt, HERE));
    }
    expect(said).toEqual([
      'receipt_record_id',
      'receipt_payload_hash',
      'receipt_rev',
      'receipt_key_id',
      'receipt_signature',
      'receipt_ledger_epoch',
    ]);
  });

  it.each([0, 1, 3])(
    "take no true receipt of another epoch than the phone's, %i",
    (ledgerEpoch) => {
      const receipt = vector('later-epoch');
      expect(checkReceipt(receipt, { ...HERE, ledgerEpoch })).toBe('receipt_ledger_epoch');
      expect(checkReceipt(receipt, { ...HERE, ledgerEpoch: 2 })).toBe(receipt);
    },
  );

  it('take a receipt of an older epoch where every restore since has left its entry (PA-25)', () => {
    const at = (ledgerEpoch: number, floors: HeldHere['floors']) =>
      checkReceipt(good, { ...HERE, ledgerEpoch, floors });
    expect(good).toMatchObject({ ledger_epoch: 1, ledger_no: 1042 });
    expect(at(2, { '2': 1042 })).toBe(good);
    expect(at(3, { '2': 1042, '3': 5000 })).toBe(good);
    const without: HeldHere['floors'][] = [
      ...[
        { '2': 1041, '3': 5000 },
        { '2': 1042, '3': 0 },
      ],
      ...[{ '3': 5000 }, { '2': 1042 }, {}],
    ];
    for (const floors of without) expect(at(3, floors)).toBe('receipt_ledger_epoch');
    // Every other check comes first, and none is any looser for it.
    const spoilt = { ...good, signature: vector('last-revision').signature };
    expect(checkReceipt(spoilt, { ...HERE, ledgerEpoch: 2, floors: { '2': 1042 } })).toBe(
      'receipt_signature',
    );
  });

  it('take a receipt for any revision that is still on the phone, and for no other', () => {
    const [first, second] = HERE.revisions;
    if (first === undefined || second === undefined) throw new Error('Too few revisions.');
    expect(checkReceipt(good, HERE)).toBe(good);
    expect(checkReceipt(good, { ...HERE, revisions: [second] })).toBe('receipt_payload_hash');
    expect(checkReceipt(good, { ...HERE, revisions: [] })).toBe('receipt_payload_hash');
  });

  it('take no receipt where the app was built without a key', () => {
    for (const { receipt } of vectors) {
      expect(checkReceipt(receipt, { ...HERE, keys: trustedKeys([]) })).toMatch(/^receipt_/);
    }
    // A key that is none is as good as not there.
    const broken = trustedKeys([{ key_id: good.key_id, public_key: 'no key' }]);
    expect(checkReceipt(good, { ...HERE, keys: broken })).toBe('receipt_key_id');
    const short = trustedKeys([{ key_id: good.key_id, public_key: 'AAAA' }]);
    expect(checkReceipt(good, { ...HERE, keys: short })).toBe('receipt_signature');
  });

  const none: Readonly<Record<string, unknown>> = {
    nothing: undefined,
    null: null,
    'a text': 'received',
    'a list': [good],
    'an empty thing': {},
    ...Object.fromEntries(
      Object.keys(good).map((name) => [`one without ${name}`, { ...good, [name]: undefined }]),
    ),
    'one whose number is a text': { ...good, ledger_no: '1042' },
    'one whose number has a fraction': { ...good, ledger_no: 1042.5 },
    'one whose number no phone can hold': { ...good, ledger_no: 2 ** 53 },
    'one whose revision is a text': { ...good, rev: '1' },
    'one whose epoch is a text': { ...good, ledger_epoch: '1' },
    'one whose time is a number': { ...good, server_time: 1804484769120 },
  };
  it.each(Object.keys(none))('take for no receipt at all: %s', (what) => {
    expect(checkReceipt(none[what], HERE)).toBe('receipt_unreadable');
  });

  it('take no signature that is not written as one', () => {
    for (const signature of [`${good.signature}\n`, good.signature.slice(0, -2), 'signed', '=']) {
      expect(checkReceipt({ ...good, signature }, HERE)).toBe('receipt_signature');
    }
  });
});
