import { median } from '@/services/collection';
import { trustedKeys } from '@/services/sync/keys';
import { checkReceipt } from '@/services/sync/receipt-check';

import reference from '../../../../../data/reference/receipt/vectors.json';

import type { Line, Section } from './sections';

type Reference = typeof reference;
type Vector = Reference['vectors'][number];

const TIMES = 100;

/** Lets the phone draw and answer a tap in between. */
const breathe = () => new Promise((goOn) => setTimeout(goOn));

/** The app's own check of a receipt, on the vectors that the server's signing is held to (S08). */
export function receiptsOf(given: Reference, now: () => number): Section {
  const { trusted_keys, phone_holds, vectors } = given;
  const revisions = phone_holds.revisions.map(({ rev, payload_hash: hash }) => ({ rev, hash }));
  const keys = trustedKeys(trusted_keys);
  const here = { recordId: phone_holds.record_id, revisions, keys, floors: {} };
  // The epoch is the phone's own business, so here it goes by the one of the receipt.
  const check = ({ receipt }: Vector) =>
    checkReceipt(receipt, { ...here, ledgerEpoch: receipt.ledger_epoch });
  const isAsExpected = (vector: Vector) => {
    const said = check(vector);
    return vector.fails === null ? typeof said !== 'string' : said === `receipt_${vector.fails}`;
  };
  const believed = vectors.filter(({ fails }) => fails === null);
  /** Neither the build nor the vectors change while the app runs, so once is enough. */
  let measured: readonly Line[] | null = null;

  return {
    id: 'receipts',
    title: 'self_check.receipts',

    async lines(isStillThere) {
      if (measured !== null) return measured;
      let right = 0;
      for (const vector of vectors) {
        await breathe();
        if (isAsExpected(vector)) right += 1;
      }
      // Only a receipt that passes is checked to the end, its signature included.
      const taken: number[] = [];
      for (let time = 0; time < TIMES; time += 1) {
        const vector = believed[time % believed.length];
        await breathe();
        if (vector === undefined || !isStillThere()) return [];
        const began = now();
        check(vector);
        taken.push(now() - began);
      }
      const tenths = median(taken.map((ms) => ms * 10)) ?? 0;
      measured = [
        {
          id: 'passed',
          words: 'self_check.vectors',
          value: `${right} of ${vectors.length}`,
          ok: right === vectors.length,
        },
        {
          id: 'verify',
          words: 'self_check.time_verify',
          value: `${tenths / 10} ms (${taken.length})`,
          ok: null,
        },
      ];
      return measured;
    },
  };
}

export const receiptsSection = receiptsOf(reference, () => performance.now());
