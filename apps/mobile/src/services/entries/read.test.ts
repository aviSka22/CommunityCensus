/** @jest-environment node */
import type { Cursor } from '@/services/record-store/entries';
import { writeStatus } from '@/services/record-store/phone-status';
import { ANNA, chance, openStoreOn, rowsOf } from '@/services/record-store/testing';
import { STEPS } from '@/storage/migrations/steps';
import { PhoneFolder } from '@/storage/node/phone';

import { CHIPS, type Chip } from './member-word';
import { createEntriesRead, PAGE, type EntriesRead } from './read';
import { become, begin, putMixed, save } from './testing';

const NONE = { keptWaiting: () => 0, othersWaiting: () => 0 };
const START = Date.parse('2027-03-01T04:00:00Z');

/** A phone whose clock the test moves, with the store of one member open. */
async function openedPhone() {
  const phone = new PhoneFolder();
  const time = { now: new Date(START) };
  const { member, store } = await openStoreOn(phone, ANNA, STEPS, { now: () => time.now });
  const later = (ms: number) => (time.now = new Date(time.now.getTime() + ms));
  return { phone, time, later, member, store, read: createEntriesRead(store, NONE) };
}

/** Every page to the end of the list, one after the other. */
async function pagesOf(read: EntriesRead, chip: Chip | null) {
  const pages = [];
  let after: Cursor | null = null;
  do {
    const page: Awaited<ReturnType<EntriesRead['page']>> = await read.page(chip, after);
    pages.push(page.entries);
    after = page.next;
  } while (after !== null);
  return pages;
}

/** The fixture `entries-mixed` of stage S18. */
async function mixed() {
  const app = await openedPhone();
  const ids = await putMixed(app);
  const names = new Map(Object.entries(ids).map(([name, id]) => [id, name]));
  return { ...app, ids, nameOf: (id: string) => names.get(id) };
}

describe('the fixture entries-mixed', () => {
  const SENT = [
    ...['received 1', 'received 2', 'received 3', 'received 4'],
    ...['held', 'secured, held before', 'trimmed 1', 'trimmed 2'],
  ];

  it('stands under the four chips as 2, 3, 8 and 2, and each lists exactly those', async () => {
    const { read, nameOf } = await mixed();
    expect(await read.counts()).toEqual({
      ...{ draft: 2, on_this_phone: 3, sent: 8, needs_attention: 2 },
    });
    const under = async (chip: Chip) =>
      (await pagesOf(read, chip)).flat().map(({ id }) => nameOf(id));
    expect(await under('draft')).toEqual(['draft', 'draft, 8 days old']);
    expect(await under('on_this_phone')).toEqual(['saved 3', 'saved 2', 'saved 1']);
    expect((await under('sent')).sort()).toEqual([...SENT].sort());
    expect(await under('needs_attention')).toEqual(['change not sent', 'stuck']);
  });

  it('says of two of them that they are with the leader', async () => {
    const { read, nameOf } = await mixed();
    const all = (await pagesOf(read, null)).flat();
    const withLeader = all.filter((one) => one.kind === 'saved' && one.withLeader);
    expect(withLeader.map(({ id }) => nameOf(id))).toEqual(['secured, held before', 'held']);
    expect(all).toHaveLength(15);
  });

  it('has the newest first, whatever its kind', async () => {
    const { read } = await mixed();
    const times = (await pagesOf(read, null)).flat().map(({ at }) => at);
    expect(times).toEqual([...times].sort().reverse());
  });

  it('says how many wait, and since when: a stuck one waits too', async () => {
    const { read, store, ids } = await mixed();
    expect(await read.waiting()).toBe(4);
    expect(await read.waiting()).toBe(await store.countWaiting());
    const first = await store.getRecord(ids['saved 1'] ?? '');
    expect(await read.oldestWaitingAt()).toBe(first?.firstSavedAt);
    expect(await read.own()).toBe(13);
  });
});

it('is no longer with the leader once the server has said that it is released', async () => {
  const { read, store, member } = await openedPhone();
  const id = await save(store);
  await become(member, id, { state: 'secured', hold_reason: 'no_live_sign_in' });
  const withLeader = async () =>
    (await read.page('sent', null)).entries.map((one) => one.kind === 'saved' && one.withLeader);
  expect(await withLeader()).toEqual([true]);
  await become(member, id, { server_status: 'released' });
  expect(await withLeader()).toEqual([false]);
});

it('needs attention when its leader has returned it, and for no other word of the server', async () => {
  const { read, store, member } = await openedPhone();
  const id = await save(store);
  await become(member, id, { state: 'received' });
  for (const said of ['released', 'duplicate', 'withdrawn', 'corrected', 'erased', 'cleared']) {
    await become(member, id, { server_status: said });
    expect(await read.counts()).toMatchObject({ sent: 1, needs_attention: 0 });
  }
  await become(member, id, { server_status: 'returned' });
  expect(await read.counts()).toMatchObject({ sent: 0, needs_attention: 1 });
  expect((await read.page('needs_attention', null)).entries).toHaveLength(1);
});

it('stands once in the list while a change of it is open, and still waits', async () => {
  const { read, store } = await openedPhone();
  const id = await save(store);
  await store.openChangeDraft(id);
  expect(await read.counts()).toEqual({
    ...{ draft: 1, on_this_phone: 0, sent: 0, needs_attention: 0 },
  });
  expect((await read.page(null, null)).entries).toMatchObject([{ kind: 'draft', id }]);
  expect(await read.own()).toBe(1);
  expect(await read.waiting()).toBe(1);
  expect(await read.waitingRecords()).toMatchObject([{ id, isOpen: true }]);
});

it('stands once also beside another one of its kind, which is not being changed', async () => {
  const { read, store } = await openedPhone();
  const [changing, other] = [await save(store), await save(store)];
  await store.openChangeDraft(changing);
  const listed = async (chip: Chip | null) =>
    (await read.page(chip, null)).entries.map(({ id, kind }) => `${kind} ${id}`).sort();
  expect(await listed(null)).toEqual([`draft ${changing}`, `saved ${other}`]);
  expect(await listed('on_this_phone')).toEqual([`saved ${other}`]);
});

it('says of 300 households with any marks what one counts by hand in the rows of the phone', async () => {
  const { read, store, member } = await openedPhone();
  const pick = chance(1827);
  const changing = new Set<unknown>();
  for (let at = 0; at < 300; at += 1) {
    const id = await save(store);
    if (pick([true, ...Array<boolean>(9).fill(false)])) {
      changing.add((await store.openChangeDraft(id)).recordId);
      continue;
    }
    await become(member, id, {
      state: pick(['saved', 'received', 'held', 'secured', 'trimmed']),
      stuck: pick([0, 0, 0, 1]),
      change_not_sent: pick([0, 0, 0, 1]),
      hold_reason: pick([null, 'no_live_sign_in', 'not_bound_phone']),
      server_status: pick([null, null, 'released', 'returned', 'duplicate', 'corrected', 'erased']),
    });
  }
  /** Design-system, section 6, and what "with your leader" means (sync-protocol, section 3). */
  const isAsked = (row: Record<string, unknown>) =>
    row['stuck'] === 1 || row['change_not_sent'] === 1 || row['server_status'] === 'returned';
  const isWithLeader = (row: Record<string, unknown>) =>
    row['state'] === 'held' || (row['hold_reason'] !== null && row['server_status'] !== 'released');
  const rows = (await rowsOf(member)).records.filter(({ id }) => !changing.has(id));
  const under = {
    on_this_phone: rows.filter((row) => !isAsked(row) && row['state'] === 'saved'),
    sent: rows.filter((row) => !isAsked(row) && row['state'] !== 'saved'),
    needs_attention: rows.filter(isAsked),
  };
  const idsIn = (some: readonly Record<string, unknown>[]) => some.map(({ id }) => id).sort();
  const counts = await read.counts();
  expect(counts.draft).toBe(changing.size);
  for (const chip of ['on_this_phone', 'sent', 'needs_attention'] as const) {
    const listed = (await pagesOf(read, chip)).flat();
    expect(listed.map(({ id }) => id).sort()).toEqual(idsIn(under[chip]));
    expect(counts[chip]).toBe(under[chip].length);
    expect(listed.length).toBeGreaterThan(20);
  }
  const all = (await pagesOf(read, null)).flat();
  const withLeader = all.filter((one) => one.kind === 'saved' && one.withLeader);
  expect(withLeader.map(({ id }) => id).sort()).toEqual(idsIn(under.sent.filter(isWithLeader)));
  expect(new Set(all.map(({ id }) => id)).size).toBe(300);
  expect(all).toHaveLength(300);
});

it('does not count a form in which nothing was given', async () => {
  const { read, store } = await openedPhone();
  await store.createDraft(1, 'meeting');
  expect((await read.counts()).draft).toBe(0);
  expect((await read.page(null, null)).entries).toEqual([]);
});

it('counts those of a file that was set aside among the waiting and the own, and no others', async () => {
  const { store } = await openedPhone();
  await save(store);
  const read = createEntriesRead(store, { keptWaiting: () => 3, othersWaiting: () => 2 });
  expect(await read.waiting()).toBe(4);
  expect(await read.own()).toBe(4);
  expect(read.othersWaiting()).toBe(2);
});

describe('a page of the list', () => {
  /** 130 households and 9 drafts. Ten households are of one second, about where a page ends. */
  async function many() {
    const app = await openedPhone();
    const { store, member, later } = app;
    const pick = chance(18);
    for (let at = 0; at < 130; at += 1) {
      if (at < 76 || at > 85) later(1_000 * pick([1, 1, 2, 60]));
      const id = await save(store);
      if (pick([true, false])) await become(member, id, { state: 'received' });
      if (pick([true, false, false, false])) await become(member, id, { stuck: 1 });
      if (at % 15 === 0) await begin(store);
    }
    return app;
  }

  it('goes on behind the one before: none is missing and none stands twice', async () => {
    const { read, store } = await many();
    const own = await read.own();
    expect(own).toBe(130);
    const pages = await pagesOf(read, null);
    expect(pages.map(({ length }) => length)).toEqual([PAGE, PAGE, 139 - 2 * PAGE]);
    const ids = pages.flat().map(({ id }) => id);
    expect(new Set(ids).size).toBe(139);
    const records = (await store.listRecords()).map(({ id }) => id);
    const drafts = (await store.listDrafts()).map(({ recordId }) => recordId);
    expect([...ids].sort()).toEqual([...records, ...drafts].sort());
  });

  it('has the chips add up to all of them, each with its own', async () => {
    const { read } = await many();
    const counts = await read.counts();
    expect(Object.values(counts).reduce((sum, count) => sum + count)).toBe(139);
    for (const chip of CHIPS) {
      expect((await pagesOf(read, chip)).flat()).toHaveLength(counts[chip]);
    }
  });

  it('has none behind the last one, also where the last one is full', async () => {
    const { read, store, later } = await openedPhone();
    expect(await read.page(null, null)).toEqual({ entries: [], next: null });
    for (let at = 0; at < PAGE; at += 1) {
      later(1_000);
      await save(store);
    }
    expect((await read.page(null, null)).next).toBeNull();
    await save(store);
    expect((await read.page(null, null)).next).not.toBeNull();
  });
});

describe('those that wait', () => {
  it('are told the oldest first, with how it went with each', async () => {
    const { read, store, later } = await openedPhone();
    const ids = [];
    for (let at = 0; at < 3; at += 1) {
      later(60_000);
      ids.push(await save(store));
    }
    const [first = '', second = ''] = ids;
    await store.sending.noteFailure([first], { code: 'busy', countsAgainstIt: false });
    await store.sending.noteFailure([first, second], {
      ...{ code: 'too_slow', countsAgainstIt: false },
    });
    const waiting = await read.waitingRecords();
    expect(waiting.map(({ id }) => id)).toEqual(ids);
    expect(waiting.map(({ attempts }) => attempts)).toEqual([
      { count: 2, lastAnswer: 'too_slow', nextAt: null },
      { count: 1, lastAnswer: 'too_slow', nextAt: null },
      null,
    ]);
    expect(waiting.every(({ reference }) => /^K7FM-\d{4}$/.test(reference))).toBe(true);
  });

  it('are told with how it went by a file of the first structure that notes it', async () => {
    const { store, member } = await openStoreOn(new PhoneFolder(), ANNA, STEPS.slice(0, 2));
    expect(member.structure).toBe(2);
    const id = await save(store);
    await store.sending.noteFailure([id], { code: 'too_slow', countsAgainstIt: false });
    expect(await createEntriesRead(store, NONE).waitingRecords()).toMatchObject([
      { id, attempts: { count: 1, lastAnswer: 'too_slow' } },
    ]);
  });

  it('are told in a file too whose structure could not be brought to this one', async () => {
    const phone = new PhoneFolder();
    const { store, member } = await openStoreOn(phone, ANNA, STEPS.slice(0, 1));
    expect(member.structure).toBe(1);
    const id = await save(store);
    const read = createEntriesRead(store, NONE);
    expect(await read.waitingRecords()).toMatchObject([{ id, attempts: null }]);
    expect(await read.counts()).toMatchObject({ on_this_phone: 1 });
    expect((await read.page(null, null)).entries).toHaveLength(1);
  });
});

it('knows when the server was last heard, from what it signed', async () => {
  const { read, store, member } = await openedPhone();
  expect(await read.lastSyncAt()).toBeNull();
  for (const [at, server_time] of [
    '2027-03-08T06:12:49.120000Z',
    '2027-03-08T06:10:00.000000Z',
  ].entries()) {
    const id = await save(store);
    const [sent] = (await store.sending.pick(20)).filter(({ recordId }) => recordId === id);
    if (sent === undefined) throw new Error('Nothing waits.');
    await store.sending.keep(
      {
        ...{ record_id: id, rev: 1, payload_hash: sent.hash, ledger_no: at + 1, ledger_epoch: 1 },
        ...{ server_time, key_id: '21fe31dfa154a261', signature: 'c2lnbmVk' },
      } as never,
      { to: 'received', answer: 'received', holdReason: null },
    );
  }
  expect(await read.lastSyncAt()).toBe('2027-03-08T06:12:49.120000Z');
  expect(await read.waiting()).toBe(0);
  // Or at a check-in, where that was later (S17).
  const checkIn = (at: string) =>
    member.database.write((transaction) => writeStatus(transaction, 'server_time', at));
  await checkIn('2027-03-08T06:12:00.000000Z');
  expect(await read.lastSyncAt()).toBe('2027-03-08T06:12:49.120000Z');
  await checkIn('2027-03-09T03:30:00.000000Z');
  expect(await read.lastSyncAt()).toBe('2027-03-09T03:30:00.000000Z');
});

it('knows it after the first check-in too, when no household has gone yet', async () => {
  const { read, member } = await openedPhone();
  await member.database.write((transaction) =>
    writeStatus(transaction, 'server_time', '2027-03-08T06:12:00.000000Z'),
  );
  expect(await read.lastSyncAt()).toBe('2027-03-08T06:12:00.000000Z');
});
