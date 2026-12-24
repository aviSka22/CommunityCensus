/** @jest-environment node */
import { rowsOf, saveAny } from '@/services/record-store/testing';
import { STEPS } from '@/storage/migrations/steps';

import { openToCheckIn, said } from './checkin-testing';
import { instructionFor } from './trim-testing';

/** Where the server's words end. */
const upTo = (ledger_no: number, epoch = 1) => ({ status_marker: { epoch, ledger_no } });

/** Two households that the server has, or holds because nobody was signed in. */
async function withTwo({ isHeld = false } = {}) {
  const app = await openToCheckIn();
  const { recordId: first } = await saveAny(app.store);
  const { recordId: second } = await saveAny(app.store);
  await app.send({ isSessionOver: isHeld });
  const row = async (recordId = first) => {
    const { records } = await rowsOf(app.member);
    return records.find(({ id }) => id === recordId) ?? {};
  };
  return { ...app, first, second, row };
}

it.each(['returned', 'duplicate', 'withdrawn', 'corrected', 'erased'])(
  'the word %s stands beside its household, with its reason, and nothing else changes',
  async (status) => {
    const { member, first, hear, row } = await withTwo();
    const before = await rowsOf(member);
    expect(await hear({ statuses: [said(first, status, 7, 'a_code')], ...upTo(9) })).toEqual([
      'records',
    ]);
    expect(await row()).toMatchObject({
      ...{ state: 'received', server_status: status },
      ...{ server_status_reason: 'a_code', server_status_ledger_no: 7 },
    });
    const after = await rowsOf(member);
    expect(after.revisions).toEqual(before.revisions);
    expect(after.receipts).toEqual(before.receipts);
    const others = ({ records }: typeof before) => records.filter(({ id }) => id !== first);
    expect(others(after)).toEqual(others(before));
    expect(after.status['status_marker']).toBe('{"epoch":1,"ledger_no":9}');
  },
);

describe('a household that was held', () => {
  it('is received once the server has let it go, and is told of as held no more', async () => {
    const { first, second, hear, row } = await withTwo({ isHeld: true });
    expect(await row()).toMatchObject({ state: 'held', hold_reason: 'no_live_sign_in' });
    const word = said(first, 'released', 7, 'signed_in_again');
    expect(await hear({ statuses: [word], ...upTo(7) })).toEqual(['records']);
    expect(await row()).toMatchObject({
      ...{ state: 'received', hold_reason: null, server_status: 'released' },
    });
    expect(await row(second)).toMatchObject({ state: 'held', hold_reason: 'no_live_sign_in' });
  });

  it('stays Secured where a copy of it is safe already', async () => {
    const { member, first, hear, row } = await withTwo({ isHeld: true });
    await member.database.write((to) => to.run("UPDATE record SET state = 'secured'"));
    await hear({ statuses: [said(first, 'released', 7)], ...upTo(7) });
    expect(await row()).toMatchObject({ state: 'secured', hold_reason: null });
  });

  /** One that the server holds, and whose answer was lost. The server has let it go since then. */
  async function releasedAt(place: (receipt: number) => number) {
    const app = await openToCheckIn();
    const { recordId } = await saveAny(app.store);
    app.server.leaving = () => Promise.reject(new TypeError());
    await expect(app.send({ isSessionOver: true })).rejects.toThrow();
    app.server.leaving = () => undefined;
    const number = place(app.server.stored.get(recordId)?.receipt.ledger_no ?? 0);
    const row = async () => (await rowsOf(app.member)).records[0];
    await app.hear({ statuses: [said(recordId, 'released', number)], ...upTo(number) });
    expect(await row()).toMatchObject({ state: 'saved', server_status: 'released' });
    await app.send({ isSessionOver: true });
    return row();
  }

  it('is received at once where the word was here before the answer that holds it', async () => {
    const released = await releasedAt((receipt) => receipt + 1);
    expect(released).toMatchObject({ state: 'received', hold_reason: null });
  });

  it('is held where the word is older: the server has lost it since, and holds it anew', async () => {
    const held = await releasedAt((receipt) => receipt - 1);
    expect(held).toMatchObject({ state: 'held', hold_reason: 'no_live_sign_in' });
  });

  it('is not received by any other word', async () => {
    const { first, hear, row } = await withTwo({ isHeld: true });
    for (const [at, status] of ['returned', 'duplicate', 'withdrawn', 'cleared'].entries()) {
      await hear({ statuses: [said(first, status, 7 + at)], ...upTo(7 + at) });
      expect(await row()).toMatchObject({ state: 'held', hold_reason: 'no_live_sign_in' });
    }
  });
});

it('a word that is taken back is gone, and cannot come a second time', async () => {
  const { first, hear, row } = await withTwo();
  await hear({ statuses: [said(first, 'duplicate', 7, 'same_family')], ...upTo(7) });
  await hear({ statuses: [said(first, 'cleared', 8, 'same_family')], ...upTo(8) });
  const cleared = {
    ...{ server_status: null, server_status_reason: null, server_status_ledger_no: 8 },
  };
  expect(await row()).toMatchObject(cleared);
  expect(
    await hear({ statuses: [said(first, 'duplicate', 7, 'same_family')], ...upTo(7) }),
  ).toEqual([]);
  expect(await row()).toMatchObject(cleared);
});

describe('forward-only: what the server says goes on from what the phone has', () => {
  it.each([
    ['an older word', 6, upTo(9)],
    ['the same word once more', 7, upTo(9)],
    ['a newer word of an epoch that the phone does not go by', 12, upTo(12, 2)],
    ['one of an epoch before', 12, upTo(12, 0)],
  ])('%s changes no row', async (_what, ledgerNo, marker) => {
    const { member, first, hear } = await withTwo();
    await hear({ statuses: [said(first, 'returned', 7, 'incomplete')], ...upTo(9) });
    const before = await rowsOf(member);
    const words = [said(first, 'withdrawn', ledgerNo, 'by_family')];
    expect(await hear({ statuses: words, ...marker })).toEqual([]);
    expect(await rowsOf(member)).toEqual(before);
  });

  it('the marker only rises, also where nothing is said of any household', async () => {
    const { hear, status } = await withTwo();
    await hear({ statuses: [], ...upTo(9) });
    await hear({ statuses: [], ...upTo(8) });
    expect((await status())['status_marker']).toBe('{"epoch":1,"ledger_no":9}');
    await hear({ statuses: [], ...upTo(10) });
    expect((await status())['status_marker']).toBe('{"epoch":1,"ledger_no":10}');
  });

  it('all stays as it is where nothing was told, as on the upload credential', async () => {
    const { member, first, hear } = await withTwo();
    await hear({ statuses: [said(first, 'returned', 7)], ...upTo(9) });
    const before = await rowsOf(member);
    expect(await hear({})).toEqual([]);
    expect(await hear({ statuses: [said(first, 'withdrawn', 12)] })).toEqual([]);
    expect(await rowsOf(member)).toEqual(before);
  });
});

it('after a restore the phone asks on from its own place where that lies below the floor', async () => {
  const { server, hear, status } = await withTwo();
  await hear({ statuses: [], ...upTo(1200) });
  // Between the two the server may have said something that the phone has not heard yet.
  await hear({ resend: [instructionFor(server.current, 2, 1550)] }, server.keys);
  expect((await status())['status_marker']).toBe('{"epoch":2,"ledger_no":1200}');
  await hear({ resend: [instructionFor(server.current, 3, 1100)] }, server.keys);
  expect((await status())['status_marker']).toBe('{"epoch":3,"ledger_no":1100}');
});

it('a word on a household that is in no file here changes nothing, and is passed over', async () => {
  const { member, first, hear, row } = await withTwo();
  const { records } = await rowsOf(member);
  const elsewhere = '0190f1d2-0000-7000-8000-000000000000';
  const words = [said(elsewhere, 'withdrawn', 7), said(first, 'returned', 8)];
  expect(await hear({ statuses: words, ...upTo(8) })).toEqual(['records']);
  expect(await row()).toMatchObject({ server_status: 'returned' });
  expect((await rowsOf(member)).records).toHaveLength(records.length);
});

it('a file from before the check-in, which is only lent, is left as it is', async () => {
  const app = await openToCheckIn(undefined, { steps: STEPS.slice(0, 6) });
  const { recordId } = await saveAny(app.store);
  await app.send({ isSessionOver: true });
  const { records, revisions } = await rowsOf(app.member);
  await app.hear({ statuses: [said(recordId, 'released', 7)], ...upTo(7) });
  expect(await rowsOf(app.member)).toMatchObject({ records, revisions });
});
