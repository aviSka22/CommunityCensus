/** @jest-environment node */
import { createClient } from '@/network/client';
import { chance, ANNA, BINA, openStoreOn, PLACE, saveAny } from '@/services/record-store/testing';
import type { RecordStore } from '@/services/record-store/store';
import type { SyncEvent } from '@/services/sync/events';
import type { Ending } from '@/services/record-store/sending';
import { FakeServer, TestClock } from '@/services/sync/testing';
import { PhoneFolder } from '@/storage/node/phone';

import { createOwnEntries } from './own-entries';
import { FakeOwnEntries, type Registered } from './testing';

const MINUTE_MS = 60_000;
const counts = { received: 0, held: 0, failedChecks: 0, stayed: 0 };
const isOver = (result: Ending = 'all_sent'): SyncEvent => ({
  ...{ kind: 'run_finished', result, counts },
});
const quiet = async () => {
  for (let turn = 0; turn < 60; turn += 1) await new Promise(setImmediate);
};

/** So many households that came from another phone, the first one the newest. */
const fromElsewhere = (many: number, change: Partial<Registered> = {}): Registered[] =>
  Array.from({ length: many }, (_, at) => ({
    ...{ record_id: `e${String(at).padStart(4, '0')}`, reference: `N2QD-${1000 - at}` },
    ...{ village_id: PLACE.village_id, status: 'active' as const },
    collected_at: new Date(Date.parse('2026-12-01T10:00:00Z') - at * MINUTE_MS).toISOString(),
    ...change,
  }));

/** Anna's app on a phone, with a server that knows her and Bina. */
async function world() {
  const phone = new PhoneFolder();
  const census = new FakeServer();
  for (const member of [ANNA, BINA]) census.sessions.set(`cca_${member}`, member);
  const server = new FakeOwnEntries(census);
  const clock = new TestClock();
  let ticks = Date.parse('2027-03-08T05:46:03Z');
  const { store, member } = await openStoreOn(phone, ANNA, undefined, {
    now: () => new Date((ticks += 60_000)),
  });
  const app = { records: store as RecordStore | null, kept: 0, isOffline: false };
  const listeners = new Set<(event: SyncEvent | null) => void>();
  const own = createOwnEntries({
    server: createClient({
      ...{ baseUrl: 'https://census.example', appVersion: '0.1.0', appBuild: '1' },
      ...{ platform: 'android', osVersion: '14', newKey: () => 'key' },
      credentials: {
        installId: () => 'install',
        accessToken: (id) => `cca_${id ?? ''}`,
        renew: () => Promise.resolve(null),
      },
      fetch: server.fetch as typeof fetch,
    }),
    open: { records: () => app.records, keptWaiting: () => app.kept },
    places: {
      get: (id) =>
        Promise.resolve(
          id === PLACE.village_id ? ({ id, names: { en: 'Sample', kn: 'ಮಾದರಿ' } } as never) : null,
        ),
    },
    isOffline: () => Promise.resolve(app.isOffline),
    clock,
  });
  own.start({
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  });
  /** A run of the engine is over. */
  const run = async (result?: Ending) => {
    listeners.forEach((listener) => listener(isOver(result)));
    await quiet();
  };
  /** The server has these households of the open file, and the phone has its receipts. */
  const send = async () => {
    for (const { recordId, bytes, rev, hash } of await store.sending.pick(100)) {
      const receipt = { record_id: recordId, rev, payload_hash: hash } as never;
      census.stored.set(recordId, {
        bytes: Buffer.from(bytes),
        rev,
        holdReason: undefined,
        receipt,
      });
      await store.sending.keep(
        {
          ...{ record_id: recordId, rev, payload_hash: hash, ledger_no: census.stored.size },
          ...{ ledger_epoch: 1, server_time: '2027-03-08T06:12:49.120000Z' },
          ...{ key_id: '21fe31dfa154a261', signature: 'c2lnbmVk' },
        } as never,
        { to: 'received', answer: 'received', holdReason: null },
      );
    }
  };
  const limits = () => server.asked.map(({ limit }) => limit);
  return { phone, census, server, clock, store, member, app, own, run, send, limits };
}

describe('how many households of the member are not on this phone', () => {
  it('is asked for once after the households have gone, in one small question', async () => {
    const { own, run, limits, store, send } = await world();
    for (let one = 0; one < 3; one += 1) await saveAny(store);
    await send();
    expect(own.elsewhere()).toBe(0);
    expect(own.state().elsewhere).toBeNull();
    await run();
    expect(own.state()).toMatchObject({ elsewhere: 0, isAsking: false, hasFailed: false });
    for (let more = 0; more < 5; more += 1) await run();
    // For most members there is nothing more, and then no list is ever asked for.
    expect(limits()).toEqual([1]);
  });

  it('are those that the server has beyond the ones that came from here', async () => {
    const { own, run, store, send, server } = await world();
    server.added.set(ANNA, fromElsewhere(40));
    server.added.set(BINA, fromElsewhere(7));
    for (let one = 0; one < 3; one += 1) await saveAny(store);
    await send();
    // One waits, and is not at the server.
    await saveAny(store);
    await run();
    expect(own.elsewhere()).toBe(40);
    expect(own.state().at).toBe('2027-03-08T06:12:49.120000Z');
  });

  it.each(['failed', 'sign_in_needed', 'certificate_date'] as const)(
    'is not asked for after a run that ended so: %s',
    async (result) => {
      const { run, limits } = await world();
      await run(result);
      expect(limits()).toEqual([]);
    },
  );

  it('is asked for again once nothing waits that the server may have had without a receipt', async () => {
    const { own, run, limits, store, send, census } = await world();
    const { recordId, bytes, rev } = await saveAny(store);
    // The server has it, and the answer was lost.
    census.stored.set(recordId, {
      bytes: Buffer.from(bytes),
      rev,
      holdReason: undefined,
      receipt: {} as never,
    });
    await run('some_left');
    expect(own.elsewhere()).toBe(1);
    await run('some_left');
    expect(limits()).toEqual([1, 1]);
    await send();
    await run();
    expect(own.elsewhere()).toBe(0);
    await run();
    expect(limits()).toEqual([1, 1, 1]);
  });

  it('is asked for again when a file that was set aside has given its households up', async () => {
    const { own, run, limits, server, app } = await world();
    app.kept = 5;
    await run();
    expect(own.elsewhere()).toBe(0);
    await run();
    expect(limits()).toEqual([1]);
    // They are at the server now, and in no list of this phone.
    app.kept = 0;
    server.added.set(ANNA, fromElsewhere(5));
    await run();
    expect(own.elsewhere()).toBe(5);
    await run();
    expect(limits()).toEqual([1, 1]);
  });

  it('is right also where households go out while the server is asked', async () => {
    const { own, run, limits, server, store, send } = await world();
    server.added.set(ANNA, fromElsewhere(4));
    await saveAny(store);
    await saveAny(store);
    let isFirst = true;
    server.arriving = async () => {
      // After the phone has counted, and before the server does.
      if (isFirst) await send();
      isFirst = false;
    };
    await run();
    expect(own.elsewhere()).toBe(4);
    expect(limits()).toEqual([1, 1]);
  });

  it('is asked for three times at most, however many go out meanwhile', async () => {
    const { own, run, limits, server, store, send } = await world();
    server.added.set(ANNA, fromElsewhere(4));
    server.arriving = async () => {
      await saveAny(store);
      await send();
    };
    await run();
    expect(limits()).toEqual([1, 1, 1]);
    expect(own.elsewhere()).toBe(4);
  });

  it('is none, and never fewer, where the server has lost some that came from here', async () => {
    const { own, run, store, send, census } = await world();
    for (let one = 0; one < 3; one += 1) await saveAny(store);
    await send();
    census.stored.delete([...census.stored.keys()][0] ?? '');
    await run();
    expect(own.elsewhere()).toBe(0);
  });

  it('is nothing that the phone knows while there is no answer, and is asked for after the next run', async () => {
    const { own, run, limits, server, app } = await world();
    server.added.set(ANNA, fromElsewhere(2));
    app.isOffline = true;
    await run();
    expect(own.state()).toMatchObject({ elsewhere: null, hasFailed: true, isAsking: false });
    expect(own.elsewhere()).toBe(0);
    expect(limits()).toEqual([]);
    app.isOffline = false;
    server.arriving = () => Promise.reject(new TypeError());
    await run();
    expect(own.state()).toMatchObject({ elsewhere: null, hasFailed: true });
    server.arriving = () => undefined;
    server.refused = [500, 'internal_error'];
    await run();
    expect(own.elsewhere()).toBe(0);
    server.refused = null;
    await run();
    expect(own.state()).toMatchObject({ elsewhere: 2, hasFailed: false });
  });

  it('is never that of the member before, however late the answer comes', async () => {
    const { own, run, server, app, phone } = await world();
    server.added.set(ANNA, fromElsewhere(9));
    let answer = (): void => undefined;
    server.arriving = () => new Promise((resolve) => (answer = resolve));
    const asking = run();
    await quiet();
    app.records = (await openStoreOn(phone, BINA)).store;
    expect(own.elsewhere()).toBe(0);
    server.arriving = () => undefined;
    server.added.set(BINA, fromElsewhere(1));
    await run();
    expect(own.elsewhere()).toBe(1);
    answer();
    await asking;
    await quiet();
    expect(own.state()).toMatchObject({ elsewhere: 1, isAsking: false });
    app.records = null;
    expect(own.elsewhere()).toBe(0);
    expect(own.state().elsewhere).toBeNull();
    await own.list();
    await own.more();
    expect(server.asked.map(({ member }) => member)).toEqual([BINA, ANNA]);
  });
});

describe('the list of them', () => {
  it('holds what is not on this phone, the newest first, each with what the server says', async () => {
    const { own, server, store, send } = await world();
    const held = {
      status: 'held' as const,
      record_id: 'held',
      collected_at: '2026-12-02T20:00:00Z',
    };
    const unread = {
      ...{ record_id: 'unread', reference: null, village_id: null, collected_at: null },
      ...{ status: 'held' as const, received_at: '2026-11-01T00:00:00Z' },
    };
    server.added.set(ANNA, [
      ...fromElsewhere(2),
      ...fromElsewhere(1, held),
      ...fromElsewhere(1, unread),
      ...fromElsewhere(1, {
        record_id: 'far',
        village_id: 'unknown',
        collected_at: '2026-10-01T00:00:00Z',
      }),
    ]);
    for (let one = 0; one < 3; one += 1) await saveAny(store);
    await send();
    await own.list();
    const village = { en: 'Sample', kn: 'ಮಾದರಿ' };
    expect(own.state()).toEqual({
      ...{ elsewhere: 5, hasMore: false, isAsking: false, hasFailed: false },
      at: '2027-03-08T06:12:49.120000Z',
      entries: [
        // In India it is the next day already.
        { id: 'held', reference: 'N2QD-1000', village, collectedOn: '2026-12-03', status: 'held' },
        {
          id: 'e0000',
          reference: 'N2QD-1000',
          village,
          collectedOn: '2026-12-01',
          status: 'active',
        },
        {
          id: 'e0001',
          reference: 'N2QD-999',
          village,
          collectedOn: '2026-12-01',
          status: 'active',
        },
        { id: 'unread', reference: null, village: null, collectedOn: null, status: 'held' },
        {
          id: 'far',
          reference: 'N2QD-1000',
          village: null,
          collectedOn: '2026-10-01',
          status: 'active',
        },
      ],
    });
  });

  it('is asked for in pages as the member goes down, and never beyond the last one', async () => {
    const { own, server, limits, store, send } = await world();
    server.added.set(ANNA, fromElsewhere(130));
    // 25 of this phone are newer, and stand on the first page of the server.
    for (let one = 0; one < 25; one += 1) await saveAny(store);
    await send();
    await own.list();
    expect(limits()).toEqual([1, 100]);
    expect(own.state()).toMatchObject({ elsewhere: 130, hasMore: true });
    expect(own.state().entries).toHaveLength(75);
    await own.more();
    expect(limits()).toEqual([1, 100, 100]);
    expect(own.state()).toMatchObject({ hasMore: false });
    const ids = own.state().entries.map(({ id }) => id);
    expect(ids).toEqual(fromElsewhere(130).map(({ record_id: id }) => id));
    await own.more();
    expect(limits()).toHaveLength(3);
  });

  it('goes on through pages that hold nothing new until it has found some', async () => {
    const { own, server, limits, store, send } = await world();
    server.added.set(ANNA, fromElsewhere(3));
    for (let one = 0; one < 210; one += 1) await saveAny(store);
    for (let round = 0; round < 3; round += 1) await send();
    await own.list();
    expect(own.state()).toMatchObject({ elsewhere: 3, hasMore: false });
    expect(own.state().entries).toHaveLength(3);
    expect(limits()).toEqual([1, 100, 100, 100]);
  });

  it('is asked for again when the page is opened after five minutes, and not before', async () => {
    const { own, server, limits, clock } = await world();
    server.added.set(ANNA, fromElsewhere(2));
    await own.list();
    await clock.pass(5 * MINUTE_MS - 1, quiet);
    await own.list();
    expect(limits()).toEqual([1, 100]);
    server.added.set(ANNA, fromElsewhere(3));
    await clock.pass(1, quiet);
    await own.list();
    expect(limits()).toEqual([1, 100, 1, 100]);
    expect(own.state().entries).toHaveLength(3);
  });

  it('is asked for anew when the member says so, however fresh it is', async () => {
    const { own, server, limits } = await world();
    server.added.set(ANNA, fromElsewhere(2));
    await own.list();
    server.added.set(ANNA, fromElsewhere(3));
    await own.list({ isAskedFor: true });
    expect(limits()).toEqual([1, 100, 1, 100]);
    expect(own.state().entries).toHaveLength(3);
  });

  it('is asked for with the number that is known, where the run has asked for that already', async () => {
    const { own, run, server, limits } = await world();
    server.added.set(ANNA, fromElsewhere(2));
    await run();
    await own.list();
    expect(limits()).toEqual([1, 100]);
    expect(own.state().entries).toHaveLength(2);
  });

  it('keeps what it had when the server cannot be asked, and goes on when it is tried again', async () => {
    const { own, server, clock } = await world();
    server.added.set(ANNA, fromElsewhere(120));
    await own.list();
    expect(own.state().entries).toHaveLength(100);
    server.refused = [503, 'try_later'];
    await own.more();
    expect(own.state()).toMatchObject({ hasFailed: true, isAsking: false, hasMore: true });
    expect(own.state().entries).toHaveLength(100);
    await clock.pass(6 * MINUTE_MS, quiet);
    await own.list();
    expect(own.state()).toMatchObject({ hasFailed: true });
    expect(own.state().entries).toHaveLength(100);
    server.refused = null;
    await own.list({ isAskedFor: true });
    expect(own.state()).toMatchObject({ hasFailed: false, hasMore: true });
    await own.more();
    expect(own.state().entries).toHaveLength(120);
  });

  it('holds nothing of the member before, however late a page comes', async () => {
    const { own, run, server, app, phone } = await world();
    server.added.set(ANNA, fromElsewhere(3));
    await run();
    let answer = (): void => undefined;
    server.arriving = () => new Promise((resolve) => (answer = resolve));
    const listing = own.list();
    await quiet();
    app.records = (await openStoreOn(phone, BINA)).store;
    server.arriving = () => undefined;
    server.added.set(BINA, fromElsewhere(1));
    await run();
    answer();
    await listing;
    await quiet();
    expect(own.state()).toMatchObject({ elsewhere: 1, entries: [] });
  });

  it('is asked for once, however often the page asks meanwhile', async () => {
    const { own, server, limits } = await world();
    server.added.set(ANNA, fromElsewhere(130));
    await Promise.all([own.list(), own.list(), own.list()]);
    expect(limits()).toEqual([1, 100]);
    await Promise.all([own.more(), own.more()]);
    expect(limits()).toEqual([1, 100, 100]);
    expect(new Set(own.state().entries.map(({ id }) => id)).size).toBe(130);
  });

  it('has each of them once, also one that the server has put further back meanwhile', async () => {
    const { own, server } = await world();
    const all = fromElsewhere(130);
    server.added.set(ANNA, all);
    await own.list();
    // It could not be read, stood where it came in, and stands now where it was collected.
    const [first, ...others] = all;
    server.added.set(ANNA, [...others, { ...first!, collected_at: '2020-01-01T00:00:00.000Z' }]);
    await own.more();
    const ids = own.state().entries.map(({ id }) => id);
    expect(ids).toEqual(all.map(({ record_id: id }) => id));
  });

  it('writes nothing on the phone', async () => {
    const { own, run, server, phone, member, store } = await world();
    server.added.set(ANNA, fromElsewhere(130));
    await saveAny(store);
    const written: string[] = [];
    phone.fault = (step) => {
      if (/BEGIN|INSERT|UPDATE|DELETE|COMMIT/.test(step)) written.push(step);
    };
    const rows = async () => ({
      tables: await member.database.all('SELECT name FROM sqlite_master ORDER BY name'),
      records: await member.database.all('SELECT * FROM record'),
      status: await member.database.all('SELECT * FROM phone_status'),
    });
    const before = await rows();
    await run();
    await own.list();
    await own.more();
    expect(own.state().entries).toHaveLength(130);
    expect(written).toEqual([]);
    expect(await rows()).toEqual(before);
  });
});

it('adds up on phones on which households are saved, sent and lost at any moment', async () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const { own, run, store, send, server } = await world();
    const pick = chance(seed);
    const many = pick([0, 1, 40, 130]);
    server.added.set(ANNA, fromElsewhere(many));
    let saved = 0;
    for (let step = 0; step < 12; step += 1) {
      const what = pick(['save', 'save', 'send', 'run', 'list'] as const);
      if (what === 'save') {
        await saveAny(store);
        saved += 1;
      }
      if (what === 'send') await send();
      if (what === 'run') await run();
      if (what === 'list') await own.list();
      const { elsewhere, entries } = own.state();
      if (elsewhere !== null)
        expect({ seed, step, elsewhere }).toEqual({ seed, step, elsewhere: many });
      expect(entries.length).toBeLessThanOrEqual(many);
    }
    expect((await store.countByState()).saved + (await store.countByState()).received).toBe(saved);
  }
});
