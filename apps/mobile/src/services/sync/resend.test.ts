/** @jest-environment node */
import { writeStatus } from '@/services/record-store/phone-status';
import { rowsOf, saveAny, saveChange } from '@/services/record-store/testing';
import type { ResendInstruction } from '@/services/record-store/types';
import { STEPS } from '@/storage/migrations/steps';
import { PhoneFolder } from '@/storage/node/phone';

import type { CheckinAnswer } from './answer-part';
import { openToCheckIn, said } from './checkin-testing';
import {
  ALL,
  bytesOn,
  checkIn,
  DAY,
  instructionFor,
  markerFor,
  MINUTE,
  openSecured,
  restored,
  statesOn,
} from './trim-testing';

/** Households in the server's ledger, from 1001 on. */
async function openSent(count = 4, { isHeld = false } = {}) {
  const opened = await openToCheckIn();
  const { store, server, member } = opened;
  const ids: string[] = [];
  while (ids.length < count) ids.push((await saveAny(store)).recordId);
  await opened.send({ isSessionOver: isHeld });
  return {
    ...{ ...opened, ids },
    hear: (more: Partial<CheckinAnswer>) => opened.hear(more, server.keys),
    states: async () => Object.values(await statesOn(member)),
    receipts: async () =>
      (await rowsOf(member)).receipts.map(({ record_id: recordId, ledger_epoch, ledger_no }) => [
        ...[ids.indexOf(String(recordId)), ledger_epoch, ledger_no],
      ]),
  };
}
type Sent = Awaited<ReturnType<typeof openSent>>;
const secured = ({ server }: Pick<Sent, 'server'>, upTo: number, ledger_epoch = server.epoch) => ({
  secured: markerFor(server.current, upTo, { ledger_epoch }),
});

describe('restore-and-resend', () => {
  it.each<[string, (sent: Sent) => Promise<unknown>, boolean]>([
    ['received', () => Promise.resolve(), false],
    ['held', () => Promise.resolve(), true],
    ['secured', (sent) => sent.hear(secured(sent, ALL)), false],
  ])('brings back what was %s and stood above the floor', async (state, reach, isHeld) => {
    const sent = await openSent(4, { isHeld });
    const { member, server, store, hear, send, states, receipts } = sent;
    await reach(sent);
    const bytes = await bytesOn(member);
    const before = (await rowsOf(member)).records;
    expect(await hear({ resend: [restored(server, 1002)] })).toEqual(['records', 'saved']);

    expect(await states()).toEqual([state, state, 'saved', 'saved']);
    const { records } = await rowsOf(member);
    expect(records.slice(0, 2)).toEqual(before.slice(0, 2));
    const again = { resend_rev: 1, received_rev: 1, trim_at: null };
    expect(records.slice(2)).toEqual([
      expect.objectContaining(again),
      expect.objectContaining(again),
    ]);
    expect(await store.countWaiting()).toBe(2);
    await send();

    // The server has all four again in the very bytes of Save. The older receipts stay as history.
    expect(server.stored.size).toBe(4);
    for (const { record_id: recordId, bytes: saved } of bytes) {
      expect(server.stored.get(recordId)?.bytes.toString('hex').toUpperCase()).toBe(saved);
    }
    expect(await bytesOn(member)).toEqual(bytes);
    expect(await receipts()).toEqual([
      ...[0, 1, 2, 3].map((at) => [at, 1, 1001 + at]),
      ...[2, 3].map((at) => [at, 2, 1001 + at]),
    ]);
    const sentAnew = (await rowsOf(member)).records.slice(2);
    expect(sentAnew.map((record) => [record['state'], record['resend_rev']])).toEqual([
      ...[1, 2].map(() => ['received', null]),
    ]);
    // Each is secured by the receipt that counts, whichever epoch it is of.
    await hear(secured(sent, 1004));
    expect(await states()).toEqual(['secured', 'secured', 'secured', 'secured']);
  });

  it('can only tell of those whose bytes are gone, and tells it at every restore', async () => {
    const opened = await openSecured({ count: 4 });
    const { ids, checkIn: ask, member, server, hear, status, file } = opened;
    await ask(7 * DAY);
    await ask(7 * DAY + MINUTE);
    const before = await rowsOf(member);
    expect(before.revisions).toEqual([]);

    expect(await hear({ resend: [restored(server, 1002)] }, server.keys)).toEqual(['records']);
    expect((await rowsOf(member)).records).toEqual(before.records);
    const lost = async () => JSON.parse((await status())['trimmed_above_floor'] ?? '') as string[];
    expect(await lost()).toEqual(ids.slice(2));
    // The next report has told of them. A second restore goes back further. It took one more, and it
    // can have taken that report too: then nobody else knows what the first one took.
    const isTold = () =>
      file.write((transaction) => writeStatus(transaction, 'trimmed_above_floor', '[]'));
    await isTold();
    await hear({ resend: [restored(server, 1001)] }, server.keys);
    expect(await lost()).toEqual(ids.slice(1));

    // After a loss that nobody told, the floor is 0: no entry counts any more, whatever comes later.
    await isTold();
    await hear({ resend: [instructionFor(server.current, 4, 0)] }, server.keys);
    expect(await lost()).toEqual(ids);
    await isTold();
    await hear({ resend: [instructionFor(server.current, 5, ALL)] }, server.keys);
    expect(await lost()).toEqual(ids);
  });

  it('takes everything back where the floor is 0: nobody knows which entries the server has lost', async () => {
    const opened = await openSecured({ count: 2 });
    const { ids: gone, checkIn: ask, store, member, server, send, hear, status } = opened;
    await ask(7 * DAY);
    await ask(7 * DAY + MINUTE);
    const kept: string[] = [];
    for (const isSessionOver of [false, true]) {
      kept.push((await saveAny(store)).recordId);
      await send({ isSessionOver });
    }
    await hear({
      statuses: [...gone, ...kept].map((id, at) => said(id, 'corrected', 1500 + at)),
      status_marker: { epoch: 1, ledger_no: 1600 },
    });
    const bytes = await bytesOn(member);
    expect(Object.values(await statesOn(member))).toEqual([
      ...['trimmed', 'trimmed', 'received', 'held'],
    ]);

    // Its ledger is there, and may have others under every number. So its marker is good for nothing
    // that this phone was told before.
    server.stored.clear();
    server.epoch = 2;
    const resend = [instructionFor(server.current, 2, 0)];
    const all = { resend, secured: markerFor(server.current, ALL, { ledger_epoch: 2 }) };
    expect(await hear(all, server.keys)).toEqual(['records', 'saved']);
    expect(Object.values(await statesOn(member))).toEqual([
      ...['trimmed', 'trimmed', 'saved', 'saved'],
    ]);
    expect(await status()).toMatchObject({
      ...{ trimmed_above_floor: JSON.stringify(gone), epoch_floors: '{"2":0}' },
      status_marker: '{"epoch":2,"ledger_no":0}',
    });
    const { records } = await rowsOf(member);
    expect(records.map((record) => record['server_status'])).toEqual(Array(4).fill(null));
    await send();
    expect([...server.stored.keys()]).toEqual(kept);
    expect(Object.values(await statesOn(member)).slice(2)).toEqual(['received', 'received']);
    expect(await bytesOn(member)).toEqual(bytes);
  });

  it('sends the revision that the server had, and never the change that was made since', async () => {
    const { store, member, server, send, hear } = await openToCheckIn();
    const { recordId } = await saveAny(store);
    server.leaving = () => {
      throw new TypeError();
    };
    await expect(send()).rejects.toThrow('failed');
    server.leaving = () => undefined;
    await saveChange(member, recordId);
    await send();
    const bytes = await bytesOn(member);
    await hear({ resend: [restored(server, 1000)] }, server.keys);
    const record = async () => (await rowsOf(member)).records[0];
    const both = { latest_rev: 2, received_rev: 1, change_not_sent: 1 };
    expect(await record()).toMatchObject({ ...both, state: 'saved', resend_rev: 1 });
    await send();
    expect(await record()).toMatchObject({ ...both, state: 'received', resend_rev: null });
    expect(server.stored.get(recordId)?.bytes.toString('hex').toUpperCase()).toBe(bytes[0]?.bytes);
    expect(await bytesOn(member)).toEqual(bytes);
  });

  it('leaves alone what the server never had', async () => {
    const { store, member, server, hear } = await openSent(1);
    const { recordId: waits } = await saveAny(store);
    const { recordId: open } = await store.createDraft(1, 'meeting');
    const before = await rowsOf(member);
    await hear({ resend: [restored(server, 1000)] });
    const { records, revisions } = await rowsOf(member);
    expect(records[1]).toEqual(before.records[1]);
    expect(records[1]).toMatchObject({ id: waits, state: 'saved', resend_rev: null });
    expect(revisions).toEqual(before.revisions);
    expect(await store.getDraft(open)).not.toBeNull();
  });

  it('goes on from the last word that it has heard, where that stood below the floor', async () => {
    const { server, hear, status } = await openSent(1);
    await hear({ statuses: [], status_marker: { epoch: 1, ledger_no: 1200 } });
    await hear({ resend: [instructionFor(server.current, 2, 1550)] });
    // What the server said between the two is still to come.
    expect((await status())['status_marker']).toBe('{"epoch":2,"ledger_no":1200}');
  });

  it('forgets the later words above the floor, which come again under lower numbers', async () => {
    const { ids, server, hear, member, status } = await openSent(3);
    const [one = '', other = '', third = ''] = ids;
    await hear({
      statuses: [said(one, 'withdrawn', 1500, 'family_asked'), said(other, 'corrected', 1600)],
      status_marker: { epoch: 1, ledger_no: 1700 },
    });
    const resend = [instructionFor(server.current, 2, 1550)];
    const words = async () =>
      (await rowsOf(member)).records.map((record) => [
        ...[record['server_status'], record['server_status_ledger_no']],
      ]);
    await hear({ resend });
    expect(await words()).toEqual([
      ['withdrawn', 1500],
      [null, null],
      [null, null],
    ]);
    // From here on the server is asked for what it said since.
    expect((await status())['status_marker']).toBe('{"epoch":2,"ledger_no":1550}');
    await hear({
      ...{ resend, statuses: [said(third, 'erased', 1551), said(other, 'corrected', 1552)] },
      status_marker: { epoch: 2, ledger_no: 1552 },
    });
    expect(await words()).toEqual([
      ['withdrawn', 1500],
      ['corrected', 1552],
      ['erased', 1551],
    ]);
  });
});

describe('a file that the app before this one has written', () => {
  it.each([
    ['as it is', false],
    ['after its step to this structure', true],
  ])('sends again what the server had, %s', async (_when, isStepTaken) => {
    const phone = new PhoneFolder();
    const before = await openToCheckIn(phone, { steps: STEPS.slice(0, 6) });
    const { store, server, member } = before;
    // One was changed after its reply was lost. One the server never had, and it was changed too.
    const [first, second] = [await saveAny(store), await saveAny(store)];
    server.leaving = () => {
      throw new TypeError();
    };
    await expect(before.send()).rejects.toThrow('failed');
    server.leaving = () => undefined;
    await saveChange(member, first.recordId);
    await before.send();
    const third = await saveAny(store);
    await saveChange(member, third.recordId);
    const bytes = await bytesOn(member);

    await before.hear({ resend: [restored(server, 1000)] }, server.keys);
    expect(Object.values(await statesOn(member))).toEqual(['saved', 'saved', 'saved']);
    expect(server.stored.size).toBe(0);
    let now = before;
    if (isStepTaken) {
      await member.database.close();
      now = await openToCheckIn(phone, { server });
      const { records } = await rowsOf(now.member);
      expect(records.map((record) => record['resend_rev'])).toEqual([1, 1, null]);
    }
    await now.send();
    const sent = [first, second, third].map(({ recordId }) => server.stored.get(recordId)?.rev);
    expect(sent).toEqual([1, 1, 2]);
    expect(await bytesOn(now.member)).toEqual(bytes);
    const { records } = await rowsOf(now.member);
    expect(records.map((record) => record['change_not_sent'])).toEqual([1, 0, 0]);
  });
});

describe('an instruction that does not count', () => {
  type Spoil = (good: ResendInstruction, sent: Sent) => unknown;
  it.each<[string, Spoil]>([
    ['is not signed', ({ signature: _none, ...instruction }) => instruction],
    ['has an empty signature', (good) => ({ ...good, signature: '' })],
    ['names a key that is unknown', (good) => ({ ...good, key_id: '0'.repeat(16) })],
    [
      'is signed by nobody whom the phone knows',
      (_good, { server }) =>
        instructionFor({ ...server.current, secret: new Uint8Array(32).fill(7) }, 2, 1000),
    ],
    ['was given another floor', (good) => ({ ...good, floor: 1000 })],
    ['was given another epoch', (good) => ({ ...good, ledger_epoch: 3 })],
    ['leaps over one', (_good, { server }) => instructionFor(server.current, 3, 1000)],
    ['is nothing', () => null],
  ])('%s: nobody follows it, nor what comes after it', async (_what, spoil) => {
    const sent = await openSent();
    const { server, member, hear, states } = sent;
    const before = await rowsOf(member);
    const good = instructionFor(server.current, 2, 1002);
    const next = instructionFor(server.current, 3, 1001);
    const resend = [spoil(good, sent), good, next] as CheckinAnswer['resend'];
    // A marker of an epoch that the phone does not know of secures nothing.
    expect(await hear({ resend, ...secured(sent, ALL, 3) })).toEqual([]);
    const { status, ...rows } = await rowsOf(member);
    expect({ ...rows, status: before.status }).toEqual(before);
    expect(status['ledger_epoch']).toBeUndefined();
    // Both come again, and then they are followed one after the other.
    await hear({ resend: [good, next], ...secured(sent, ALL, 3) });
    expect(await states()).toEqual(['secured', 'saved', 'saved', 'saved']);
    expect((await rowsOf(member)).status).toMatchObject({
      ledger_epoch: '3',
      epoch_floors: '{"2":1002,"3":1001}',
    });
  });

  it('was followed before: it takes nothing back a second time', async () => {
    const sent = await openSent();
    const { server, member, hear, send } = sent;
    const resend = [restored(server, 1002)];
    await hear({ resend });
    // The numbers go on from the floor, so those of the new receipts stand above it too.
    await send();
    const before = await rowsOf(member);
    expect(await hear({ resend })).toEqual([]);
    expect({ ...(await rowsOf(member)), status: before.status }).toEqual(before);
    // Nor where the next one comes with it, and that one is followed.
    await hear({ resend: [...resend, restored(server, 1003)] });
    expect(await sent.states()).toEqual(['received', 'received', 'received', 'saved']);
  });
});

it('old-epoch-after-resend: a receipt that the restore took marks nothing as sent', async () => {
  const { server, member, hear, send, states, receipts } = await openSent(2);
  await hear({ resend: [instructionFor(server.current, 2, 1001)] });
  const before = await rowsOf(member);
  // The server says that it holds it, and brings the receipt of before. That entry is gone by its
  // own signed word.
  await expect(send()).rejects.toThrow('some_left');
  expect(await states()).toEqual(['received', 'saved']);
  expect(await receipts()).toEqual([
    [0, 1, 1001],
    [1, 1, 1002],
  ]);
  expect((await rowsOf(member)).records[1]).toMatchObject({ resend_rev: 1, received_rev: 1 });
  expect((await rowsOf(member)).revisions).toEqual(before.revisions);
});

it('reply-lost-then-restore: the older receipt counts where the restore has left its entry', async () => {
  const { store, server, member, send, hear } = await openToCheckIn();
  await saveAny(store);
  server.leaving = () => {
    throw new TypeError();
  };
  await expect(send()).rejects.toThrow('failed');
  server.leaving = () => undefined;
  expect(await hear({ resend: [restored(server, 1001)] }, server.keys)).toEqual(['records']);
  expect(Object.values(await statesOn(member))).toEqual(['saved']);
  await send();
  expect((await rowsOf(member)).receipts).toMatchObject([{ ledger_epoch: 1, ledger_no: 1001 }]);
  expect(Object.values(await statesOn(member))).toEqual(['received']);
  await hear(secured({ server }, 1001), server.keys);
  expect(Object.values(await statesOn(member))).toEqual(['secured']);
  expect(await store.countWaiting()).toBe(0);
});

describe('a household that the server has taken twice', () => {
  /**
   * Its reply was lost, and so was its entry, 1008, and nobody knew. It went once more, as 1013. Then
   * a copy is restored that ends at 1011 and has the first entry.
   */
  async function openTakenTwice() {
    const sent = await openSent(0);
    const { store, server, hear, send } = sent;
    const { recordId } = await saveAny(store);
    server.receipt = (receipt) => ({ ...receipt, ledger_no: 1013 });
    await send();
    await hear({ resend: [instructionFor(server.current, 2, 1011)] });
    server.receipt = (receipt) => ({ ...receipt, ledger_no: 1008 });
    await send();
    expect(await sent.receipts()).toEqual([
      [-1, 1, 1013],
      [-1, 1, 1008],
    ]);
    expect(await sent.states()).toEqual(['received']);
    return { ...sent, recordId };
  }

  it('is secured by the entry that the ledger still has, and not held back by the higher one', async () => {
    const sent = await openTakenTwice();
    await sent.hear(secured(sent, 1007, 2));
    expect(await sent.states()).toEqual(['received']);
    await sent.hear(secured(sent, 1008, 2));
    expect(await sent.states()).toEqual(['secured']);
  });

  it('goes again only where a restore has taken that entry too', async () => {
    const { server, hear, states } = await openTakenTwice();
    await hear({ resend: [instructionFor(server.current, 3, 1008)] });
    expect(await states()).toEqual(['received']);
    await hear({ resend: [instructionFor(server.current, 4, 1007)] });
    expect(await states()).toEqual(['saved']);
  });

  /** The server had lost 1008, and its own signed list has shown it. The household is 1020 now. */
  async function openLostOnce() {
    const sent = await openSent(0);
    const { store, server, member, hear, send } = sent;
    await saveAny(store);
    server.receipt = (receipt) => ({ ...receipt, ledger_no: 1008 });
    await send();
    await hear(secured(sent, 1015));
    await checkIn(sent, 7 * DAY);
    server.stored.clear();
    expect((await checkIn(sent, 7 * DAY + MINUTE)).changed).toEqual(['saved']);
    server.receipt = (receipt) => ({ ...receipt, ledger_no: 1020 });
    await send();
    expect(Object.values(await statesOn(member))).toEqual(['received']);
    return sent;
  }

  it('is not secured by an entry that was lost, though its receipt is still there', async () => {
    const sent = await openLostOnce();
    // This copy was made before the household came again.
    await sent.hear(secured(sent, 1019));
    expect(await sent.states()).toEqual(['received']);
    await sent.hear(secured(sent, 1020));
    expect(await sent.states()).toEqual(['secured']);
  });

  it('goes again where a restore has taken its new entry, though the lost one was below the floor', async () => {
    const { server, hear, states } = await openLostOnce();
    await hear({ resend: [instructionFor(server.current, 2, 1019)] });
    expect(await states()).toEqual(['saved']);
  });
});

describe('two-restores-offline', () => {
  /** The last of three was lost by the first restore, and the second left more than the first. */
  async function openTwice() {
    const sent = await openSent(3);
    const first = restored(sent.server, 1002);
    const second = restored(sent.server, 1010);
    return { ...sent, first, second };
  }

  it('is sent again, and secured only by its new receipt', async () => {
    const sent = await openTwice();
    const { member, hear, send, states, receipts, first, second } = sent;
    // The number of the old receipt is below the second floor and below the marker.
    expect(await hear({ resend: [first, second], ...secured(sent, ALL) })).toEqual([
      ...['records', 'saved'],
    ]);
    expect(await states()).toEqual(['secured', 'secured', 'saved']);
    await hear(secured(sent, ALL + 1));
    expect(await states()).toEqual(['secured', 'secured', 'saved']);
    await send();
    expect((await receipts()).slice(2)).toEqual([
      [2, 1, 1003],
      [2, 3, 1003],
    ]);
    expect(await states()).toEqual(['secured', 'secured', 'received']);
    await hear(secured(sent, ALL + 2));
    expect(await states()).toEqual(['secured', 'secured', 'secured']);
    expect((await rowsOf(member)).records[2]).toMatchObject({ resend_rev: null });
  });

  it('secures nothing while the first instruction is withheld', async () => {
    const sent = await openTwice();
    const { member, server, hear, states, ids, second } = sent;
    const before = await rowsOf(member);
    const word = { statuses: [said(ids[0] ?? '', 'withdrawn', 1020)] };
    const answer = { ...word, status_marker: { epoch: 3, ledger_no: 1020 } };
    expect(await hear({ resend: [second], ...answer, ...secured(sent, ALL) })).toEqual([]);
    expect({ ...(await rowsOf(member)), status: before.status }).toEqual(before);
    expect((await rowsOf(member)).status['ledger_epoch']).toBeUndefined();
    // The word of the server comes again with both of them.
    const first = instructionFor(server.current, 2, 1002);
    await hear({ resend: [first, second], ...answer, ...secured(sent, ALL) });
    expect(await states()).toEqual(['secured', 'secured', 'saved']);
    expect((await rowsOf(member)).records[0]).toMatchObject({ server_status: 'withdrawn' });
  });

  it('takes the same entry under the epoch of now, where the second copy still held it', async () => {
    const sent = await openTwice();
    const { ids, server, hear, send, states, receipts, first, second } = sent;
    await hear({ resend: [first, second] });
    // The second copy was made before the first restore, so the entry of before is there again.
    server.receipt = (receipt) => ({ ...receipt, ledger_no: 1003, ledger_epoch: 3 });
    await send();
    expect((await receipts()).filter(([at]) => at === 2)).toEqual([
      [2, 1, 1003],
      [2, 3, 1003],
    ]);
    await hear(secured(sent, 1003));
    expect(await states()).toEqual(ids.map(() => 'secured'));
  });
});
