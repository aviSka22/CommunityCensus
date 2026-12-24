/** @jest-environment node */
import { Phone, refusal, renewed } from '@/dev/phone';
import { ANNA, BINA, finalOf, saveAny } from '@/services/record-store/testing';
import type { AfterBatches } from '@/services/sync/engine';
import type { SyncEvent } from '@/services/sync/events';
import { FakeServer, TestClock } from '@/services/sync/testing';
import { Killed } from '@/storage/node/phone';

import {
  appOfAnna,
  appWith,
  checkins,
  cut,
  HOUR,
  MINUTE,
  on,
  openSendingApp,
  rowsFor,
  SECOND,
  type SendingApp,
  sizes,
} from './testing';

const kinds = (events: readonly SyncEvent[]) => events.map(({ kind }) => kind);

describe('a run is started by', () => {
  it.each<[string, (app: Awaited<ReturnType<typeof appWith>>) => Promise<unknown>]>([
    ['the app that is brought to the front', ({ app }) => app.toFront()],
    ['a network that is back', ({ app }) => app.findNetwork()],
    ['Sync now', ({ app }) => app.triggers.syncNow()],
    ['a push', ({ app }) => app.triggers.onPush()],
    ['the background', ({ app }) => app.triggers.inBackground(new AbortController().signal)],
    ['the end of a wait', ({ app }) => app.pass(HOUR)],
  ])('%s, and sends what waits', async (_what, start) => {
    const parts = await appWith(2);
    await start(parts);
    await parts.app.quiet();
    expect(sizes(parts.server)).toEqual([2]);
    expect(kinds(parts.app.events)).toEqual(
      expect.arrayContaining(['run_started', 'record_changed', 'run_finished']),
    );
    expect(await parts.app.records().countByState()).toMatchObject({ saved: 0, received: 2 });
  });

  it('a Save, a sign-in, and an app that is opened', async () => {
    const { phone, server, clock, app } = await appOfAnna();
    await app.save(1);
    expect(sizes(server)).toEqual([1]);
    server.arriving = () => Promise.reject(new TypeError());
    await app.save(1);
    server.arriving = () => undefined;
    server.requests.length = 0;
    await app.signIn(ANNA, { access_token: 'cca_again' });
    expect(on(server)).toEqual(['cca_again']);
    const connect = cut(server);
    await app.save(1);
    expect(() => app.end()).toThrow(Killed);
    connect();
    server.requests.length = 0;
    const next = await openSendingApp({ phone, server, clock });
    expect(on(server)).toEqual(['cca_again']);
    expect(await next.records().countWaiting()).toBe(0);
  });

  it('nothing where nobody is signed in, and by nothing once the app has let go of it', async () => {
    const parts = { phone: new Phone(), server: new FakeServer(), clock: new TestClock() };
    const app = await openSendingApp(parts);
    await app.toFront();
    await app.findNetwork();
    expect(await app.triggers.syncNow()).toBeNull();
    expect(await app.triggers.inBackground(new AbortController().signal)).toBeNull();
    expect(app.events).toEqual([]);
    expect(parts.server.requests).toEqual([]);
  });

  it('nothing that is typed into a form, though a household waits', async () => {
    const { server, app } = await appWith(1);
    const records = app.records();
    const { recordId } = await records.createDraft(1, 'meeting');
    for (const name of ['ಅ', 'ಅಆ', 'ಅಆಇ']) await records.putAnswer(recordId, null, 'name', name);
    await app.quiet();
    expect(server.requests).toEqual([]);
  });
});

describe('one run', () => {
  it('sends the oldest first, 20 at a time, and tells how it went', async () => {
    const { server, app, ids } = await appWith(45);
    const run = await app.triggers.syncNow();
    expect(sizes(server)).toEqual([20, 20, 5]);
    expect(server.requests.flatMap(({ items }) => items.map((item) => item.record_id))).toEqual(
      ids,
    );
    const counts = { received: 45, held: 0, failedChecks: 0, stayed: 0 };
    expect(run).toEqual({ memberId: ANNA, ending: 'all_sent', ...counts });
    expect(app.events.at(-1)).toEqual({
      kind: 'run_finished',
      result: 'all_sent',
      counts: expect.objectContaining({ received: 45 }) as object,
    });
    expect(app.engine.status()).toMatchObject({
      ...{ waiting: 0, isRunning: false, inFlight: [], nextRunAt: null, paused: null },
      last: { result: 'all_sent', at: '2027-03-08T06:00:00Z' },
    });
  });

  it('is the only one, whatever comes during it, and takes what is saved meanwhile', async () => {
    const { server, app } = await appWith(1);
    let answer = (): void => undefined;
    server.arriving = () => new Promise((resolve) => (answer = resolve));
    const run = app.triggers.syncNow();
    while (server.requests.length === 0) await new Promise((next) => setImmediate(next));
    app.start.front();
    app.start.network();
    const { recordId } = await saveAny(app.records());
    expect(await app.triggers.syncNow()).toBeNull();
    expect(await app.triggers.onPush()).toBeNull();
    expect(server.requests).toHaveLength(1);
    server.arriving = () => undefined;
    answer();
    expect(await run).toMatchObject({ ending: 'all_sent', received: 2 });
    await app.quiet();
    expect(server.requests).toHaveLength(2);
    expect(server.requests[1]?.items[0]?.record_id).toBe(recordId);
    expect(kinds(app.events).filter((kind) => kind === 'run_started')).toHaveLength(1);
  });

  it('looks once more for what was saved after its last look', async () => {
    const saved: string[] = [];
    let saveOne = () => Promise.resolve();
    const { server, app, ids } = await appWith(1, { afterBatches: () => saveOne() });
    saveOne = async () => {
      saveOne = () => Promise.resolve();
      saved.push((await saveAny(app.records())).recordId);
    };
    await app.triggers.syncNow();
    const sent = server.requests.map(({ items }) => items.map((item) => item.record_id));
    expect(sent).toEqual([ids, saved]);
    expect(kinds(app.events).filter((kind) => kind === 'run_started')).toHaveLength(1);
  });

  it('is followed by another at once where the network came back while its request died', async () => {
    const { server, app } = await appWith(1);
    let lose = (): void => undefined;
    server.arriving = () => new Promise((_ends, fail) => (lose = () => fail(new TypeError())));
    const run = app.triggers.syncNow();
    while (server.requests.length === 0) await new Promise((next) => setImmediate(next));
    app.start.network();
    server.arriving = () => undefined;
    lose();
    expect(await run).toMatchObject({ ending: 'failed', received: 0 });
    await app.quiet();
    // No time went by: nobody waited for the thirty seconds.
    expect(server.requests).toHaveLength(2);
    expect(await app.records().countWaiting()).toBe(0);
  });

  it('leaves out a household of which a change is open, and sends the change once it is saved', async () => {
    const { server, app, ids } = await appWith(3);
    const [first = '', second = '', third = ''] = ids;
    const records = app.records();
    await records.openChangeDraft(second);
    await app.triggers.syncNow();
    const sent = () => server.requests.flatMap(({ items }) => items.map((one) => one.record_id));
    expect(sent()).toEqual([first, third]);
    expect(app.engine.status().waiting).toBe(1);
    // Given up, it goes by itself.
    await records.discardChangeDraft(second);
    await app.quiet();
    expect(sent()).toEqual([first, third, second]);
  });

  it('says of each household whether it is on its way, so that no change is opened then', async () => {
    const { server, app, ids } = await appWith(1);
    const [recordId = ''] = ids;
    let answer = (): void => undefined;
    server.arriving = () => new Promise((resolve) => (answer = resolve));
    const run = app.triggers.syncNow();
    while (server.requests.length === 0) await new Promise((next) => setImmediate(next));
    expect(app.engine.isSending(recordId)).toBe(true);
    expect(app.engine.status()).toMatchObject({ inFlight: [recordId], isRunning: true });
    const refused = { trouble: 'sending' };
    await expect(app.records().openChangeDraft(recordId)).rejects.toMatchObject(refused);
    const settled = app.engine.whenSettled(recordId);
    answer();
    await settled;
    // A receipt has come: from here on nobody changes it.
    expect(app.engine.isSending(recordId)).toBe(false);
    const saved = { trouble: 'not_saved' };
    await expect(app.records().openChangeDraft(recordId)).rejects.toMatchObject(saved);
    await run;
  });

  it('says so also where its member has signed in again since, and works on the same file', async () => {
    const { server, app, ids } = await appWith(1);
    const [recordId = ''] = ids;
    let answer = (): void => undefined;
    server.arriving = () => new Promise((resolve) => (answer = resolve));
    const run = app.triggers.syncNow();
    while (server.requests.length === 0) await new Promise((next) => setImmediate(next));
    const before = app.records();
    await app.start.signIn(ANNA);
    expect(app.records()).not.toBe(before);
    const change = () => app.records().openChangeDraft(recordId);
    await expect(change()).rejects.toMatchObject({ trouble: 'sending' });
    const settled = app.engine.whenSettled(recordId);
    answer();
    await settled;
    await expect(change()).rejects.toMatchObject({ trouble: 'not_saved' });
    await run;
  });

  it('writes nothing where nothing waits, however often it comes', async () => {
    const { phone, server, app } = await appOfAnna();
    await app.save(1);
    server.requests.length = 0;
    const written: string[] = [];
    phone.disk.fault = (step) => {
      if (/: (INSERT|UPDATE|DELETE)/.test(step)) written.push(step);
    };
    for (let time = 0; time < 3; time += 1) await app.triggers.syncNow();
    await app.findNetwork();
    expect(server.requests).toEqual([]);
    expect(written).toEqual([]);
  });
});

describe('a household that is changed after its Save', () => {
  async function change(app: SendingApp, recordId: string, name: string) {
    await app.records().openChangeDraft(recordId);
    await app.records().save(recordId, finalOf({ head_name: name }));
    await app.quiet();
  }

  it('goes as it was saved last, and every revision stays on the phone', async () => {
    const { phone, server, app, ids } = await appWith(1);
    const [recordId = ''] = ids;
    const connect = cut(server);
    for (const name of ['ಎರಡು', 'ಮೂರು']) await change(app, recordId, name);
    connect();
    server.requests.length = 0;
    await app.findNetwork();
    const items = server.requests.flatMap((request) => request.items);
    expect(items).toMatchObject([{ record_id: recordId, rev: 3 }]);
    expect(server.stored.get(recordId)).toMatchObject({ rev: 3 });
    expect(await rowsFor(phone, 'revision')).toMatchObject([{ rev: 1 }, { rev: 2 }, { rev: 3 }]);
    const row = { id: recordId, state: 'received', received_rev: 3, change_not_sent: 0 };
    expect(await rowsFor(phone, 'record')).toMatchObject([row]);
  });

  it('stays as the server has it where the first receipt was lost, and goes no more', async () => {
    const { phone, server, app, ids } = await appWith(1);
    const [recordId = ''] = ids;
    server.leaving = () => Promise.reject(new TypeError());
    await app.findNetwork();
    expect(server.stored.get(recordId)).toMatchObject({ rev: 1 });
    expect(await app.records().countWaiting()).toBe(1);
    await change(app, recordId, 'ಎರಡು');
    server.leaving = () => undefined;
    await app.findNetwork();
    const row = { id: recordId, state: 'received', latest_rev: 2, change_not_sent: 1 };
    expect(await rowsFor(phone, 'record')).toMatchObject([row]);
    expect(await rowsFor(phone, 'receipt')).toMatchObject([{ record_id: recordId, rev: 1 }]);
    expect(await rowsFor(phone, 'revision')).toMatchObject([{ rev: 1 }, { rev: 2 }]);
    server.requests.length = 0;
    for (let time = 0; time < 3; time += 1) await app.triggers.syncNow();
    expect(server.requests).toEqual([]);
    expect(app.engine.status()).toMatchObject({ waiting: 0, last: { result: 'all_sent' } });
  });
});

it('ten triggers at once renew a token that is nearly over once, and it goes before the households', async () => {
  const { phone, server, app } = await appWith(20);
  await app.leave();
  // It was given for twelve hours.
  await app.pass(12 * HOUR - 4 * MINUTE);
  phone.sent.length = 0;
  phone.replies = [renewed(1)];
  server.sessions.set('cca_new_1', ANNA);
  await Promise.all(Array.from({ length: 10 }, () => app.triggers.syncNow()));
  expect(phone.sent.map(({ route }) => route)).toEqual(['/v1/signin/refresh']);
  expect(on(server)).toEqual(['cca_new_1']);
  expect(sizes(server)).toEqual([20]);
});

describe('a session that is over', () => {
  const words = [
    ['has expired', 'session_expired'],
    ['is that of a member who was switched off', 'member_switched_off'],
    ['is that of an owner who is locked', 'frozen'],
    ['was replaced by another phone', 'phone_replaced'],
    ['is that of a phone that was lost', 'phone_lost'],
  ] as const;

  it.each(words)('keeps no household back where it %s', async (_what, word) => {
    const { phone, server, clock, app } = await appWith(20);
    if (word === 'session_expired') server.sessions.clear();
    else server.refused.set(ANNA, [403, word]);
    phone.replies = [refusal(401, 'session_expired')];
    await app.findNetwork();
    expect(on(server)).toEqual([`cca_${ANNA}`, `ccu_${ANNA}`]);
    expect(await app.records().countByState()).toMatchObject({ saved: 0, held: 20 });
    expect(app.engine.status()).toMatchObject({ sessionOver: word, paused: null, waiting: 0 });

    // The session is asked no second time, not even by an app that is started again.
    await app.save(1);
    expect(on(server).slice(2)).toEqual([`ccu_${ANNA}`]);
    expect(() => app.end()).toThrow(Killed);
    const next = await openSendingApp({ phone, server, clock });
    await next.save(1);
    expect(on(server).slice(2)).toEqual([`ccu_${ANNA}`, `ccu_${ANNA}`]);
    expect(await next.records().countByState()).toMatchObject({ saved: 0, held: 22 });
    // Nothing of all this stopped for a sign-in.
    expect(kinds([...app.events, ...next.events])).not.toContain('paused');

    server.refused.clear();
    await next.signIn(ANNA, { access_token: 'cca_again' });
    expect(next.engine.status().sessionOver).toBeNull();
    await next.save(1);
    expect(on(server).at(-1)).toBe('cca_again');
    expect(await next.records().countByState()).toMatchObject({ received: 1, held: 22 });
  });

  it('pauses the sending only where the server refuses the credential too', async () => {
    const { phone, server, app, ids } = await appWith(1);
    server.sessions.clear();
    server.credentials.clear();
    phone.replies = [refusal(401, 'session_expired')];
    await app.findNetwork();
    expect(app.engine.status()).toMatchObject({ paused: 'sign_in', waiting: 1 });
    expect(app.events).toContainEqual({ kind: 'paused', reason: 'sign_in' });
    // It is nobody's fault but that of the sign-in.
    const attempts = await rowsFor(phone, 'sync_attempt');
    expect(attempts).toMatchObject([{ record_id: ids[0], consecutive_failures: 0 }]);
    // It ends with the sign-in, and not only once a request has got through.
    const paused: unknown[] = [];
    server.arriving = () => void paused.push(app.engine.status().paused);
    await app.signIn(ANNA);
    expect(paused).toEqual([null]);
    expect(app.events).toContainEqual({ kind: 'resumed' });
    expect(app.engine.status()).toMatchObject({ paused: null, waiting: 0 });
  });

  it('lets the request on the credential end too, as soon as somebody else signs in', async () => {
    const { server, app } = await appWith(1);
    server.refused.set(ANNA, [403, 'member_switched_off']);
    const waits: AbortSignal[] = [];
    server.arriving = (stops) => {
      if (on(server).at(-1) !== `ccu_${ANNA}`) return;
      waits.push(stops);
      return new Promise(() => undefined);
    };
    const run = app.triggers.syncNow();
    while (waits.length === 0) await new Promise((next) => setImmediate(next));
    server.arriving = () => undefined;
    await app.start.signIn(BINA);
    expect(waits.map(({ aborted }) => aborted)).toEqual([true]);
    await run;
    await app.quiet();
    // What she has left goes after his, once more on her credential.
    expect(on(server).at(-1)).toBe(`ccu_${ANNA}`);
    expect(server.stored.size).toBe(1);
  });

  it('is asked again from the next batch on, where a sign-in comes during the run', async () => {
    const { phone, server, app } = await appWith(45);
    server.sessions.clear();
    phone.replies = [refusal(401, 'session_expired')];
    let signing: Promise<void> | null = null;
    server.leaving = async () => {
      if (signing !== null) return;
      server.leaving = () => undefined;
      signing = app.signIn(ANNA, { access_token: 'cca_again' });
      // Until it is done: this request was still on its way.
      while (app.auth.accessToken() !== 'cca_again') await new Promise((go) => setImmediate(go));
    };
    await app.triggers.syncNow();
    await signing;
    expect(on(server)).toEqual([`cca_${ANNA}`, `ccu_${ANNA}`, 'cca_again', 'cca_again']);
    expect(await app.records().countByState()).toMatchObject({ saved: 0, received: 25, held: 20 });
  });
});

describe('the check-in', () => {
  it('comes after the households, in twenty of twenty runs', async () => {
    const order: string[] = [];
    const { afterBatches } = checkins(order);
    const { server, app } = await appOfAnna({ afterBatches });
    for (let time = 0; time < 20; time += 1) {
      const connect = cut(server);
      await app.save(1);
      await app.leave();
      await app.pass(6 * MINUTE);
      connect();
      order.length = 0;
      server.arriving = () => void order.push('households');
      await app.toFront();
      expect(order).toEqual(['households', 'opened']);
    }
    // With no moment due there is none.
    order.length = 0;
    await app.save(1);
    expect(order).toEqual(['households']);
  });

  it('is asked for at five of the seven moments, and the last asks for nothing at all', async () => {
    const log: string[] = [];
    const server = new FakeServer();
    const afterBatches: AfterBatches = ({ moment }) => {
      log.push(moment);
      // From here on the phone and the server speak of the same ledger, as after S17's check-in.
      server.receipt = (receipt) => ({ ...receipt, ledger_epoch: 1 });
      return Promise.resolve();
    };
    const { app } = await appOfAnna({ server, afterBatches });
    const background = () => app.triggers.inBackground(new AbortController().signal);
    log.length = 0;
    const seen: string[][] = [];
    const moment = async (act: () => Promise<unknown>) => {
      await act();
      await app.quiet();
      seen.push(log.splice(0));
    };
    await app.leave();
    await app.pass(2 * MINUTE);
    await moment(app.toFront);
    await app.leave();
    await app.pass(6 * MINUTE);
    await moment(app.toFront);
    await moment(app.triggers.syncNow);
    await moment(async () => {
      server.receipt = (receipt) => ({ ...receipt, ledger_epoch: 2 });
      await app.save(1);
    });
    await moment(app.triggers.onPush);
    await app.leave();
    await app.pass(24 * HOUR);
    server.requests.length = 0;
    await moment(background);
    await moment(background);
    expect(seen).toEqual([[], ['opened'], ['sync_now'], ['newer_epoch'], ['push'], ['daily'], []]);
    expect(server.requests).toEqual([]);
  });

  it('knows when the app was left, also where the phone has ended it since', async () => {
    const { log, afterBatches } = checkins();
    const { phone, server, clock, app } = await appOfAnna({ afterBatches });
    let last: SendingApp = app;
    const awayFor = async (time: number) => {
      await last.leave();
      expect(() => last.end()).toThrow(Killed);
      await clock.pass(time, () => Promise.resolve());
      log.length = 0;
      phone.isSeen = true;
      last = await openSendingApp({ phone, server, clock, afterBatches });
      return [...log];
    };
    expect(await awayFor(2 * MINUTE)).toEqual([]);
    expect(await awayFor(6 * MINUTE)).toEqual(['opened']);
  });

  it('comes at the end of the run during which it was asked for', async () => {
    const { log, afterBatches } = checkins();
    const { server, app } = await appWith(1, { afterBatches });
    log.length = 0;
    const answers: unknown[] = [];
    server.arriving = async () => void answers.push(await app.triggers.syncNow(), log.length);
    await app.findNetwork();
    expect(answers).toEqual([null, 0]);
    expect(sizes(server)).toEqual([1]);
    expect(log).toEqual(['sync_now']);
  });

  it('is brought by no network and by no Save, however long ago the last one was', async () => {
    const { log, afterBatches } = checkins();
    const { app } = await appOfAnna({ afterBatches });
    await app.pass(3 * 24 * HOUR);
    log.length = 0;
    await app.findNetwork();
    await app.save(1);
    expect(log).toEqual([]);
  });

  it('waits for the households in the background too: with any to send there is none', async () => {
    const { log, afterBatches } = checkins();
    const { server, app } = await appWith(1, { afterBatches });
    await app.leave();
    await app.pass(24 * HOUR);
    log.length = 0;
    await app.triggers.inBackground(new AbortController().signal);
    expect(sizes(server)).toEqual([1]);
    expect(log).toEqual([]);
  });

  it('that a run could not get to is still due in the next one', async () => {
    const { log, afterBatches } = checkins();
    const { server, app } = await appOfAnna({ afterBatches });
    const connect = cut(server);
    await app.save(1);
    log.length = 0;
    await app.triggers.syncNow();
    expect(log).toEqual([]);
    connect();
    await app.pass(30 * SECOND);
    expect(await app.records().countWaiting()).toBe(0);
    expect(log).toEqual(['sync_now']);
  });

  it('that fails loses no household and stops no run, and waits for the next moment', async () => {
    let asked = 0;
    const afterBatches: AfterBatches = () => {
      asked += 1;
      return Promise.reject(new Error('no network'));
    };
    const { server, app } = await appWith(1, { afterBatches });
    asked = 0;
    expect(await app.triggers.syncNow()).toMatchObject({ ending: 'all_sent', received: 1 });
    expect(asked).toBe(1);
    await app.pass(4 * HOUR);
    await app.save(1);
    expect(asked).toBe(1);
    expect(sizes(server)).toEqual([1, 1]);
    // It was none, so the one of the day is still to come.
    await app.leave();
    await app.triggers.inBackground(new AbortController().signal);
    expect(asked).toBe(2);
  });

  it('is ended where its member goes, and is no one else’s', async () => {
    const seen: { memberId: string; isEnded: () => boolean }[] = [];
    let finish = (): void => undefined;
    const afterBatches: AfterBatches = ({ own, signal }) => {
      seen.push({ memberId: own?.memberId ?? 'nobody', isEnded: () => signal.aborted });
      return new Promise((resolve) => {
        finish = resolve;
        signal.addEventListener('abort', () => resolve());
      });
    };
    const parts = { phone: new Phone(), server: new FakeServer(), clock: new TestClock() };
    const app = await openSendingApp({ ...parts, afterBatches });
    void app.signIn(ANNA);
    while (seen.length === 0) await new Promise((next) => setImmediate(next));
    void app.signIn(BINA);
    while (seen.length === 1) await new Promise((next) => setImmediate(next));
    expect(seen.map(({ memberId, isEnded }) => [memberId === ANNA, isEnded()])).toEqual([
      [true, true],
      [false, false],
    ]);
    finish();
    await app.quiet();
  });
});

describe('a receipt of a newer ledger', () => {
  it('asks the server what it means, sends once more, and then counts as a failed receipt', async () => {
    const { log, afterBatches } = checkins();
    const { phone, server, app, ids } = await appWith(1, { afterBatches });
    log.length = 0;
    server.epoch = 2;
    const run = await app.triggers.inBackground(new AbortController().signal);
    expect(run).toMatchObject({ ending: 'some_left', failedChecks: 1 });
    expect(log).toEqual(['newer_epoch']);
    expect(sizes(server)).toEqual([1, 1]);
    const [attempt] = await rowsFor(phone, 'sync_attempt');
    expect(attempt).toMatchObject({ record_id: ids[0], consecutive_failures: 1 });
    expect(await rowsFor(phone, 'phone_status')).toContainEqual({
      key: 'failed_receipts',
      value: '1',
    });
    expect(await app.records().countWaiting()).toBe(1);
  });

  it('is taken once the phone knows of the ledger, and the household was never at fault', async () => {
    const log: string[] = [];
    const { phone, server, app } = await appWith(21, {
      afterBatches: ({ moment }) => {
        log.push(moment);
        // What the check-in of S17 does to the phone, this does to the server: they agree again.
        server.receipt = (receipt) => ({ ...receipt, ledger_epoch: 1 });
        return Promise.resolve();
      },
    });
    log.length = 0;
    server.receipt = (receipt) => receipt;
    server.epoch = 2;
    expect(await app.triggers.inBackground(new AbortController().signal)).toMatchObject({
      ...{ ending: 'all_sent', received: 21, failedChecks: 0 },
    });
    expect(log).toEqual(['newer_epoch']);
    expect(sizes(server)).toEqual([20, 20, 1]);
    const attempts = await rowsFor(phone, 'sync_attempt');
    expect(attempts.every(({ consecutive_failures }) => consecutive_failures === 0)).toBe(true);
  });

  it('is asked about no sooner than a busy server wants, where one answer says both', async () => {
    const { log, afterBatches } = checkins();
    const { server, app, ids } = await appWith(2, { afterBatches });
    log.length = 0;
    server.epoch = 2;
    server.instead = ({ record_id }) =>
      record_id === ids[1]
        ? { answer: 'try_later', reason: 'busy', retry_after_seconds: 90 }
        : null;
    await app.triggers.inBackground(new AbortController().signal);
    await app.pass(89 * SECOND);
    expect([sizes(server), log]).toEqual([[2], []]);
    expect(app.engine.status().paused).toBe('server_busy');
    server.instead = () => null;
    // The run before had failed too, so this is the second wait, which is longer.
    await app.pass(31 * SECOND);
    expect(log).toEqual(['newer_epoch']);
  });

  it('counts at once where the ledger is an older one, and nobody is asked about it', async () => {
    const { log, afterBatches } = checkins();
    const { server, app } = await appWith(1, { afterBatches });
    log.length = 0;
    server.epoch = 0;
    expect(await app.triggers.inBackground(new AbortController().signal)).toMatchObject({
      failedChecks: 1,
    });
    expect(log).toEqual([]);
    expect(sizes(server)).toEqual([1]);
  });

  it('counts at once where nobody can be asked, as before the check-in exists', async () => {
    const { server, app } = await appWith(1);
    server.epoch = 2;
    expect(await app.triggers.syncNow()).toMatchObject({ failedChecks: 1 });
    expect(sizes(server)).toEqual([1]);
  });
});

describe('a moment in the background', () => {
  const signal = () => new AbortController().signal;

  it('starts one run, and a second one during it starts none', async () => {
    const { server, app } = await appWith(20);
    let answer = (): void => undefined;
    server.arriving = () => new Promise((resolve) => (answer = resolve));
    const first = app.triggers.inBackground(signal());
    while (server.requests.length === 0) await new Promise((next) => setImmediate(next));
    let isOver = false;
    const second = app.triggers.inBackground(signal()).then((run) => {
      isOver = true;
      return run;
    });
    await new Promise((next) => setTimeout(next, 20));
    // The phone would end the app as soon as this is over, and the first run with it.
    expect(isOver).toBe(false);
    answer();
    expect(await first).toMatchObject({ received: 20 });
    expect(await second).toBeNull();
    expect(kinds(app.events).filter((kind) => kind === 'run_started')).toHaveLength(1);
    expect(server.stored.size).toBe(20);
  });

  it('is over when its time is, and the households are as if nobody had asked', async () => {
    const { phone, server, app, ids } = await appWith(1);
    server.arriving = (stops) =>
      new Promise((_ends, fail) => stops.addEventListener('abort', () => fail(new Error('gone'))));
    const before = await rowsFor(phone, 'sync_attempt');
    const { last, nextRunAt } = app.engine.status();
    const lastRun = app.engine.state().last;
    await app.pass(SECOND);
    const budget = new AbortController();
    const run = app.triggers.inBackground(budget.signal);
    while (server.requests.length === 0) await new Promise((next) => setImmediate(next));
    budget.abort();
    expect(await run).toMatchObject({ received: 0 });
    expect(await rowsFor(phone, 'sync_attempt')).toEqual(before);
    // It says nothing of the server, so the waits and the last result stay as they were.
    expect(app.engine.status()).toMatchObject({ last, nextRunAt, isRunning: false });
    expect(app.engine.state().last).toBe(lastRun);
    server.arriving = () => undefined;
    await app.toFront();
    expect([...server.stored.keys()]).toEqual(ids);
  });

  it('that is over too soon is no word on the network', async () => {
    const { server, app } = await appOfAnna();
    server.refused.set(ANNA, [500, 'internal']);
    await app.save(1);
    expect(app.engine.status()).toMatchObject({ waiting: 1, paused: null });
    server.refused.clear();
    server.requests.length = 0;
    server.arriving = () => new Promise(() => undefined);
    const budget = new AbortController();
    const run = app.triggers.inBackground(budget.signal);
    while (server.requests.length === 0) await new Promise((next) => setImmediate(next));
    budget.abort();
    await run;
    expect(app.engine.status().paused).toBeNull();
    expect(kinds(app.events)).not.toContain('paused');
  });

  it('that is over before it begins asks for nothing', async () => {
    const { server, app } = await appWith(1);
    expect(await app.triggers.inBackground(AbortSignal.abort())).toMatchObject({ received: 0 });
    expect(server.requests).toEqual([]);
  });

  it('in which somebody opens the app asks for their check-in too', async () => {
    const { log, afterBatches } = checkins();
    const { server, app } = await appWith(1, { afterBatches });
    await app.leave();
    await app.pass(HOUR);
    log.length = 0;
    let answer = (): void => undefined;
    server.arriving = () => new Promise((resolve) => (answer = resolve));
    const run = app.triggers.inBackground(signal());
    while (server.requests.length === 0) await new Promise((next) => setImmediate(next));
    app.start.front();
    server.arriving = () => undefined;
    answer();
    await run;
    await app.quiet();
    expect(log).toEqual(['opened']);
    expect(server.stored.size).toBe(1);
    expect(kinds(app.events).filter((kind) => kind === 'run_started')).toHaveLength(1);
  });

  it('that is over as somebody opens the app is followed by a run of theirs at once', async () => {
    const { server, app } = await appWith(1);
    server.arriving = (stops) =>
      new Promise((_ends, fail) => stops.addEventListener('abort', () => fail(new Error('gone'))));
    await app.leave();
    const budget = new AbortController();
    const run = app.triggers.inBackground(budget.signal);
    while (server.requests.length === 0) await new Promise((next) => setImmediate(next));
    app.start.front();
    server.arriving = () => undefined;
    budget.abort();
    await run;
    await app.quiet();
    expect(server.stored.size).toBe(1);
    expect(app.engine.status().waiting).toBe(0);
  });
});

describe('what the engine tells', () => {
  it('is IDs, codes and counts, and nothing that a family said', async () => {
    const { server, app, ids } = await appWith(2);
    server.instead = (_item, at) =>
      at === 0 ? { answer: 'try_later', reason: 'too_large' } : null;
    await app.triggers.syncNow();
    expect(app.events).toEqual([
      { kind: 'run_started', trigger: 'sync_now' },
      { kind: 'record_changed', recordIds: ids },
      // The run before had found no network.
      { kind: 'resumed' },
      {
        kind: 'run_finished',
        result: 'some_left',
        counts: { received: 1, held: 0, failedChecks: 0, stayed: 1 },
      },
    ]);
  });

  it('is the same status until something in it changes', async () => {
    const { app } = await appWith(1);
    const before = app.engine.status();
    const told = jest.fn();
    const stop = app.engine.subscribe(told);
    await app.records().sending.noteRequest();
    await app.quiet();
    stop();
    // The households are counted again, and there are as many as before.
    expect(told).toHaveBeenCalledWith(null);
    expect(app.engine.status()).toBe(before);
    await app.triggers.syncNow();
    expect(app.engine.status()).not.toBe(before);
    expect(app.engine.status().waiting).toBe(0);
  });

  it('knows the last run again after a new start of the app', async () => {
    const { phone, server, clock, app } = await appOfAnna();
    await app.save(1);
    const { last } = app.engine.status();
    expect(last).toEqual({ result: 'all_sent', at: '2027-03-08T06:00:00Z' });
    await app.pass(HOUR);
    expect(() => app.end()).toThrow(Killed);
    const next = await openSendingApp({ phone, server, clock });
    expect(next.engine.status().last).toEqual(last);
  });
});
