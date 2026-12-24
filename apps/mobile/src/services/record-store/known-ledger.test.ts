/** @jest-environment node */
import { isInLedger, ledgerIn, raisedBy, writeLedger, type KnownLedger } from './known-ledger';
import { writeStatus } from './phone-status';
import { openStoreOn } from './testing';
import type { VerifiedResend } from './types';

import { PhoneFolder } from '@/storage/node/phone';

const FIRST: KnownLedger = { ledgerEpoch: 1, floors: {} };
const instruction = (ledger_epoch: number, floor: number) =>
  ({ ledger_epoch, floor }) as VerifiedResend;

describe('which entries of the ledger of the server count', () => {
  it('are all of the one epoch of a phone that has heard of no restore, and no others', async () => {
    const { member } = await openStoreOn(new PhoneFolder());
    const known = await ledgerIn(member.database);
    expect(known).toEqual(FIRST);
    expect(isInLedger({ ledger_epoch: 1, ledger_no: 700_000 }, known)).toBe(true);
    expect(isInLedger({ ledger_epoch: 2, ledger_no: 1 }, known)).toBe(false);
  });

  it('is written down with each instruction, and read as it was written', async () => {
    const { member } = await openStoreOn(new PhoneFolder());
    await member.database.write(async (transaction) => {
      for (const one of [instruction(2, 700), instruction(3, 0)]) {
        await writeLedger(transaction, raisedBy(await ledgerIn(transaction), one));
      }
    });
    expect(await ledgerIn(member.database)).toEqual({
      ledgerEpoch: 3,
      floors: { '2': 700, '3': 0 },
    });
    // The server's tests read it in this form (tools/fault-injection).
    expect(
      await member.database.all("SELECT value FROM phone_status WHERE key = 'epoch_floors'"),
    ).toEqual([{ value: '{"2":700,"3":0}' }]);
  });

  it.each([
    ['at the floor of the one restore since', 2, { '2': 1042 }, true],
    ['above it', 2, { '2': 1041 }, false],
    ['where the restore has left nothing', 2, { '2': 0 }, false],
    ['at or below the floor of each', 4, { '2': 2000, '3': 1042, '4': 700_000 }, true],
    ['above the first floor and below the second', 3, { '2': 1041, '3': 2000 }, false],
    ['below the first floor and above the second', 3, { '2': 2000, '3': 1041 }, false],
    ['where nobody told of the first', 3, { '3': 2000 }, false],
    ['where nobody told of the second', 3, { '2': 2000 }, false],
  ])('an older entry %s', (_what, ledgerEpoch, floors: KnownLedger['floors'], isThere) => {
    const entry = { ledger_epoch: 1, ledger_no: 1042 };
    expect(isInLedger(entry, { ledgerEpoch, floors })).toBe(isThere);
    // What was signed for the epoch of today needs no floor, whatever its number.
    expect(isInLedger({ ...entry, ledger_epoch: ledgerEpoch }, { ledgerEpoch, floors })).toBe(true);
  });

  it.each(['', 'null', '{"2":', '[]'])(
    'are none of an older epoch where %j stands',
    async (text) => {
      const { member } = await openStoreOn(new PhoneFolder());
      await member.database.write(async (transaction) => {
        await writeStatus(transaction, 'ledger_epoch', '2');
        await writeStatus(transaction, 'epoch_floors', text);
      });
      const known = await ledgerIn(member.database);
      expect(isInLedger({ ledger_epoch: 1, ledger_no: 1 }, known)).toBe(false);
      expect(isInLedger({ ledger_epoch: 2, ledger_no: 1 }, known)).toBe(true);
    },
  );
});
