/** @jest-environment node */
import type { Cursor } from '@/services/record-store/entries';
import type { RecordStore } from '@/services/record-store/store';
import { ANNA, chance, finalOf, openStoreOn, PLACE } from '@/services/record-store/testing';
import type { OpenMember } from '@/storage/member-files';
import { STEPS } from '@/storage/migrations/steps';
import { PhoneFolder } from '@/storage/node/phone';
import type { Value } from '@/storage/ports';

import { CHIPS, type Chip } from './member-word';
import { createEntriesRead, PAGE, type EntriesRead } from './read';

const DAY_MS = 24 * 60 * 60 * 1000;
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

async function begin(store: RecordStore, name?: string): Promise<string> {
  const { recordId } = await store.createDraft(1, 'meeting');
  await store.putProgress(recordId, { atHome: 'yes' });
  await store.putPlace(recordId, PLACE);
  if (name !== undefined) await store.putAnswer(recordId, null, 'head_name', name);
  return recordId;
}
async function save(store: RecordStore, name = 'Anjali'): Promise<string> {
  const draftId = await begin(store, name);
  await store.save(draftId, finalOf({ head_name: name }));
  return draftId;
}

/** What S16 and S17 write down of a household. The moves that lead there are theirs to prove. */
async function become(
  { database }: OpenMember,
  recordId: string,
  columns: Readonly<Record<string, Value>>,
): Promise<void> {
  const set = Object.keys(columns).map((name) => `${name} = ?`);
  await database.write((transaction) =>
    transaction.run(
      `UPDATE record SET ${set.join(', ')} WHERE id = ?`,
      ...Object.values(columns),
      recordId,
    ),
  );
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
  const { store, member, later } = app;
  const ids: Record<string, string> = {};
  ids['draft, 8 days old'] = await begin(store, 'Old');
  later(8 * DAY_MS);
  const kinds: readonly (readonly [string, Readonly<Record<string, Value>>])[] = [
    ...[1, 2, 3].map((one) => [`saved ${one}`, {}] as const),
    ...[1, 2, 3, 4].map((one) => [`received ${one}`, { state: 'received' }] as const),
    ['held', { state: 'held', hold_reason: 'no_live_sign_in' }],
    ['secured, held before', { state: 'secured', hold_reason: 'not_bound_phone' }],
    ['stuck', { stuck: 1 }],
    ['change not sent', { state: 'received', change_not_sent: 1 }],
    ...[1, 2].map((one) => [`trimmed ${one}`, { state: 'trimmed' }] as const),
  ];
  for (const [name, columns] of kinds) {
    later(60_000);
    const id = await save(store, name);
    ids[name] = id;
    if (Object.keys(columns).length > 0) await become(member, id, columns);
  }
  later(60_000);
  ids['draft'] = await begin(store);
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
  const { read, store } = await openedPhone();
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
});
