/** @jest-environment node */
import { writeStatus } from '@/services/record-store/phone-status';

import { isLater, lostTrimmed, markersIn, noteLostTrimmed } from './checkin-markers';
import { openToCheckIn } from './checkin-testing';

it('the epoch comes before the number: a new one begins below the last entries of the one before', () => {
  const at = (epoch: number, ledger_no: number) => ({ epoch, ledger_no });
  expect(isLater(at(2, 10), at(1, 900))).toBe(true);
  expect(isLater(at(1, 900), at(2, 10))).toBe(false);
  expect(isLater(at(2, 11), at(2, 10))).toBe(true);
  expect(isLater(at(2, 10), at(2, 10))).toBe(false);
});

describe('what a file knows of the server’s ledger', () => {
  const NOTHING = { epoch: 1, securedUpTo: 0, status: { epoch: 1, ledger_no: 0 } };

  it('is nothing in a new one, and begins with the first epoch', async () => {
    const { member } = await openToCheckIn();
    expect(await markersIn(member.database)).toEqual(NOTHING);
  });

  it('is up to where a copy is safe only as long as that is of the same epoch', async () => {
    const { member, file } = await openToCheckIn();
    const write = (key: string, value: string) =>
      file.write((transaction) => writeStatus(transaction, key, value));
    await write('secured_up_to', '900');
    await write('secured_epoch', '1');
    expect((await markersIn(member.database)).securedUpTo).toBe(900);
    await write('ledger_epoch', '2');
    expect(await markersIn(member.database)).toMatchObject({ epoch: 2, securedUpTo: 0 });
    await write('secured_epoch', '2');
    expect((await markersIn(member.database)).securedUpTo).toBe(900);
  });

  it('is nothing where what stands there cannot be read: the server then says all of it again', async () => {
    const { member, file } = await openToCheckIn();
    await file.write((transaction) => writeStatus(transaction, 'status_marker', '{"epo'));
    expect(await markersIn(member.database)).toEqual(NOTHING);
  });
});

it('a household whose details are gone is named once, however often it is lost', async () => {
  const { member, file } = await openToCheckIn();
  await file.write((transaction) => noteLostTrimmed(transaction, ['one', 'two']));
  await file.write((transaction) => noteLostTrimmed(transaction, ['two', 'three']));
  expect(await lostTrimmed(member.database)).toEqual(['one', 'two', 'three']);
});
