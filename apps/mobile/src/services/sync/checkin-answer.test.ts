/** @jest-environment node */
import { rowsOf, saveAny } from '@/services/record-store/testing';
import { failing } from '@/storage/node/phone';

import { openToCheckIn, said } from './checkin-testing';

it('is there whole or not at all, wherever the storage fails', async () => {
  const { phone, store, member, hear } = await openToCheckIn();
  const { recordId } = await saveAny(store);
  const before = await rowsOf(member);
  const answer = {
    statuses: [said(recordId, 'duplicate', 7, 'same_family')],
    status_marker: { epoch: 1, ledger_no: 7 },
    ...{ min_collect_build: 3, min_collect_now: false },
  };
  const steps: string[] = [];
  phone.fault = (step) => void steps.push(step);
  const twin = phone.twin();
  await hear(answer);
  phone.fault = () => undefined;
  expect(await rowsOf(member)).not.toEqual(before);

  const writes = steps.filter((step) => /UPDATE|INSERT|DELETE|COMMIT/.test(step));
  expect(writes.length).toBeGreaterThan(5);
  for (const [at] of writes.entries()) {
    const other = await openToCheckIn(twin.twin());
    let left = at;
    other.phone.fault = (step) => {
      if (/UPDATE|INSERT|DELETE|COMMIT/.test(step) && left-- === 0) failing(/./)(step);
    };
    await expect(other.hear(answer)).rejects.toMatchObject({ trouble: 'storage_failed' });
    other.phone.fault = () => undefined;
    expect(await rowsOf(other.member)).toEqual(before);
  }
});
