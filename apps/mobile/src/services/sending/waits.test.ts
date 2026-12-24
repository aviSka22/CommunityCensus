/** @jest-environment node */
import { refusal } from '@/dev/phone';
import { NoAnswer } from '@/network/errors';
import { ANNA, BINA } from '@/services/record-store/testing';
import type { FakeServer } from '@/services/sync/testing';
import { Killed } from '@/storage/node/phone';

import { appWith, cut, HOUR, MINUTE, openSendingApp, rowsFor, SECOND, sizes } from './testing';

const isDown = () => Promise.reject(new TypeError());

/** From here on: the seconds after which each request comes. The server is down unless told. */
function timesAt(server: FakeServer, elapsed: () => number, act: () => unknown = isDown) {
  const from = elapsed();
  const times: number[] = [];
  server.arriving = async () => {
    times.push(Math.round((elapsed() - from) / SECOND));
    await act();
  };
  return times;
}
const isUp = () => undefined;

describe('while the server is down', () => {
  it('runs come after 30, 120, 600 and then 3,600 seconds, and the household waits', async () => {
    const { server, clock, app } = await appWith(1);
    const times = timesAt(server, clock.elapsed);
    await app.pass(3 * HOUR);
    expect(times).toEqual([30, 150, 750, 4350, 7950]);
    expect(app.engine.status()).toMatchObject({
      ...{ paused: 'no_network', waiting: 1 },
      last: { result: 'failed', at: '2027-03-08T08:12:30Z' },
      nextRunAt: '2027-03-08T09:12:30Z',
    });
  });

  it('each wait is longer by up to a fifth, as chance has it', async () => {
    const { server, clock, app } = await appWith(1, { chance: () => 0.5 });
    const times = timesAt(server, clock.elapsed);
    await app.pass(2.5 * HOUR);
    expect(times).toEqual([33, 165, 825, 4785, 8745]);
  });

  it.each(['Sync now', 'another network'])(
    '%s runs at once, and the first wait comes again after it',
    async (what) => {
      const { server, clock, app } = await appWith(1);
      timesAt(server, clock.elapsed);
      await app.pass(200 * SECOND);
      const times = timesAt(server, clock.elapsed);
      await (what === 'Sync now' ? app.triggers.syncNow() : app.findNetwork());
      await app.pass(160 * SECOND);
      expect(times).toEqual([0, 30, 150]);
    },
  );

  it('the first wait comes again also where the server holds what has got through', async () => {
    const { phone, server, clock, app } = await appWith(1);
    timesAt(server, clock.elapsed);
    await app.pass(800 * SECOND);
    timesAt(server, clock.elapsed, isUp);
    server.sessions.clear();
    phone.replies = [refusal(401, 'session_expired')];
    await app.save(1);
    expect(await app.records().countByState()).toMatchObject({ saved: 0, held: 2 });
    const times = timesAt(server, clock.elapsed);
    await app.save(1);
    await app.pass(160 * SECOND);
    expect(times).toEqual([0, 30, 150]);
  });

  it('the first wait comes again once a household has got through', async () => {
    const { server, clock, app } = await appWith(1);
    timesAt(server, clock.elapsed);
    await app.pass(800 * SECOND);
    timesAt(server, clock.elapsed, isUp);
    await app.save(1);
    expect(app.engine.status()).toMatchObject({ waiting: 0, nextRunAt: null });
    // Nothing waits, so the wait that was under way brings no run any more.
    app.events.length = 0;
    await app.pass(2 * HOUR);
    expect(app.events).toEqual([]);
    const times = timesAt(server, clock.elapsed);
    await app.save(1);
    await app.pass(160 * SECOND);
    expect(times).toEqual([0, 30, 150]);
  });

  it.each([
    ['back by a day', -24 * HOUR],
    ['back by three years', -3 * 365 * 24 * HOUR],
    ['forward by thirty days', 30 * 24 * HOUR],
  ])('a clock that is set %s neither starts a run nor puts one off', async (_how, by) => {
    const { server, clock, app } = await appWith(1);
    const times = timesAt(server, clock.elapsed);
    await app.pass(10 * SECOND);
    clock.set(clock.now().getTime() + by);
    await app.pass(200 * SECOND);
    expect(times).toEqual([30, 150]);
    timesAt(server, clock.elapsed, isUp);
    await app.pass(HOUR);
    expect(await app.records().countByState()).toMatchObject({ saved: 0, received: 1 });
    expect(server.stored.size).toBe(1);
  });

  it('no run comes while the app is left, and one as soon as it is opened', async () => {
    const { server, clock, app } = await appWith(1);
    await app.leave();
    const times = timesAt(server, clock.elapsed);
    await app.pass(3 * HOUR);
    expect(times).toEqual([]);
    await app.toFront();
    expect(times).toEqual([3 * 3600]);
  });

  it('twenty more are saved in half an hour, and all go once it is back, none twice', async () => {
    const { server, clock, app } = await appWith(1);
    timesAt(server, clock.elapsed);
    for (let time = 0; time < 20; time += 1) {
      await app.save(1);
      await app.pass(90 * SECOND);
    }
    expect(await app.records().countWaiting()).toBe(21);
    timesAt(server, clock.elapsed, isUp);
    await app.pass(HOUR);
    expect(await app.records().countByState()).toMatchObject({ saved: 0, received: 21 });
    const sent = server.requests.flatMap(({ items }) => items.map(({ record_id }) => record_id));
    expect(server.stored.size).toBe(21);
    expect(sent.slice(-21).sort()).toEqual([...server.stored.keys()].sort());
  });

  it('whoever signs in next goes on with the waits where they were', async () => {
    const { server, clock, app } = await appWith(1);
    timesAt(server, clock.elapsed);
    await app.pass(200 * SECOND);
    const times = timesAt(server, clock.elapsed);
    await app.signIn(BINA);
    await app.save(1);
    await app.pass(3700 * SECOND);
    // Bina's own file knows of no wait, but the network is that of the phone.
    expect(times).toEqual([0, 0, 3600]);
  });

  it('an app that is started again goes on with the waits where they were', async () => {
    const { phone, server, clock, app } = await appWith(1);
    timesAt(server, clock.elapsed);
    await app.pass(200 * SECOND);
    expect(() => app.end()).toThrow(Killed);
    const times = timesAt(server, clock.elapsed);
    const next = await openSendingApp({ phone, server, clock });
    // It is opened, so it tries at once. After that comes the fourth wait and not the first.
    await next.pass(4000 * SECOND);
    expect(times).toEqual([0, 3600]);
  });
});

it('a phone whose date is three years behind says so, and sends all once it is right', async () => {
  const { phone, server, clock, app } = await appWith(2);
  const connect = cut(server);
  const isNow = clock.now().getTime();
  clock.set(isNow - 3 * 365 * 24 * HOUR);
  expect(await app.triggers.syncNow()).toMatchObject({ ending: 'certificate_date', received: 0 });
  expect(app.engine.status()).toMatchObject({ paused: 'certificate_date', waiting: 2 });
  const attempts = await rowsFor(phone, 'sync_attempt');
  expect(attempts).toHaveLength(2);
  for (const row of attempts) {
    expect(row).toMatchObject({ consecutive_failures: 0, last_answer: 'out_of_reach' });
  }
  clock.set(isNow);
  connect();
  await app.pass(30 * SECOND);
  expect(app.engine.status()).toMatchObject({ paused: null, waiting: 0 });
  expect(await app.records().countByState()).toMatchObject({ saved: 0, received: 2 });
});

it('a link that is too slow is not said to be the fault of the date', async () => {
  const { clock, app } = await appWith(1, {
    through: () => () => Promise.reject(new NoAnswer('too_slow')),
  });
  clock.set(clock.now().getTime() - 3 * 365 * 24 * HOUR);
  expect(await app.triggers.syncNow()).toMatchObject({ ending: 'failed', received: 0 });
  expect(app.engine.status().paused).toBe('no_network');
});

describe('a connection that is cut at every other request', () => {
  it.each([
    ['before the server has any of them', 'arriving'],
    ['once the server has all of them', 'leaving'],
  ] as const)('lets a hundred get through, each of them once: %s', async (_when, passage) => {
    const { server, app } = await appWith(100);
    let requests = 0;
    server[passage] = () => {
      requests += 1;
      return requests % 2 === 1 ? Promise.reject(new TypeError()) : undefined;
    };
    let runs = 0;
    while ((await app.records().countWaiting()) > 0 && runs < 100) {
      runs += 1;
      await app.findNetwork();
    }
    expect(runs).toBeGreaterThan(4);
    expect(await app.records().countByState()).toMatchObject({ saved: 0, received: 100 });
    expect(server.stored.size).toBe(100);
    expect(await app.records().countStuck()).toBe(0);
  });
});

describe('a household that the server refuses again and again', () => {
  it('is tried once an hour after five refusals, holds back no other, and is never dropped', async () => {
    const { phone, server, clock, app, ids } = await appWith(20);
    const [stuck = ''] = ids;
    let isRefused = true;
    server.instead = ({ record_id }) =>
      isRefused && record_id === stuck ? { answer: 'try_later', reason: 'too_large' } : null;
    const asked = () =>
      server.requests.filter(({ items }) => items.some((item) => item.record_id === stuck)).length;
    const row = async () =>
      (await rowsFor(phone, 'sync_attempt')).find(({ record_id }) => record_id === stuck);

    const from = clock.elapsed();
    for (let time = 1; time <= 5; time += 1) {
      expect(await app.records().countStuck()).toBe(0);
      await app.triggers.syncNow();
      expect(await row()).toMatchObject({ consecutive_failures: time });
    }
    expect(await app.records().countStuck()).toBe(1);
    expect(await app.records().countByState()).toMatchObject({ saved: 1, received: 19 });

    // Nothing but the hour brings it to the server again, and everything else goes.
    await app.triggers.syncNow();
    await app.save(1);
    await app.pass(30 * MINUTE);
    await app.toFront();
    expect(asked()).toBe(5);
    expect(await app.records().countByState()).toMatchObject({ saved: 1, received: 20 });
    const minutes: number[] = [];
    server.arriving = () => void minutes.push(Math.round((clock.elapsed() - from) / MINUTE));
    await app.pass(165 * MINUTE);
    expect(minutes).toEqual([60, 120, 180]);
    expect(asked()).toBe(8);

    isRefused = false;
    await app.pass(HOUR);
    expect(await app.records().countByState()).toMatchObject({ saved: 0, received: 21 });
    expect(await app.records().countStuck()).toBe(0);
    expect(await row()).toMatchObject({ consecutive_failures: 0, next_attempt_at: null });
    await app.pass(3 * HOUR);
    expect(asked()).toBe(9);
  });
});

describe('a household that is stuck as somebody sets the clock of the phone', () => {
  it.each([
    ['a day ahead', 24 * HOUR],
    ['a day back', -24 * HOUR],
    ['a year ahead', 365 * 24 * HOUR],
    ['a year back', -365 * 24 * HOUR],
  ])('%s is tried at the next run, and from there once an hour again', async (_how, jump) => {
    const { server, clock, app } = await appWith(1);
    server.instead = () => ({ answer: 'try_later', reason: 'too_large' });
    for (let time = 0; time < 5; time += 1) await app.triggers.syncNow();
    expect(await app.records().countStuck()).toBe(1);
    clock.set(clock.now().getTime() + jump);
    const times = timesAt(server, clock.elapsed, isUp);
    await app.pass(120 * MINUTE);
    // The phone cannot tell when its hour is over, and rather asks once too often than never.
    expect(times).toEqual([30, 3630]);
    server.instead = () => null;
    await app.pass(MINUTE);
    expect(times).toEqual([30, 3630, 7230]);
    expect(app.engine.status()).toMatchObject({ waiting: 0, last: { result: 'all_sent' } });
    expect(await app.records().countStuck()).toBe(0);
  });
});

describe('a busy server', () => {
  it('is no fault of a household, is left alone for as long as it asks, and then gets them all', async () => {
    const { phone, server, app, ids } = await appWith(20);
    /** One request came for this run, and nothing brings another one before the time is over. */
    async function isLeftAlone(run: number) {
      const isAlone = () => {
        expect(server.requests).toHaveLength(run);
        const asked = server.requests.at(-1)?.items.map(({ record_id }) => record_id) ?? [];
        expect(new Set(asked).size).toBe(asked.length);
        expect(app.engine.status().paused).toBe('server_busy');
      };
      isAlone();
      await app.pass(40 * SECOND);
      expect(await app.triggers.syncNow()).toBeNull();
      expect(await app.triggers.onPush()).toBeNull();
      expect(await app.triggers.inBackground(new AbortController().signal)).toBeNull();
      await app.findNetwork();
      await app.leave();
      await app.toFront();
      await app.pass(49 * SECOND);
      isAlone();
    }

    const busy = { answer: 'try_later', reason: 'busy', retry_after_seconds: 90 };
    server.instead = ({ record_id }) => (record_id === ids[0] ? busy : null);
    expect(await app.triggers.syncNow()).toMatchObject({ received: 19, stayed: 1 });
    await isLeftAlone(1);
    server.instead = () => null;
    server.refused.set(ANNA, [503, 'try_later', 90]);
    for (let run = 2; run <= 6; run += 1) {
      await app.pass(SECOND);
      await isLeftAlone(run);
    }
    const attempts = await rowsFor(phone, 'sync_attempt');
    expect(attempts.map((row) => row['consecutive_failures'])).toEqual(Array(20).fill(0));
    expect(await app.records().countStuck()).toBe(0);

    server.refused.clear();
    await app.pass(SECOND);
    expect(await app.records().countByState()).toMatchObject({ saved: 0, received: 20 });
    expect(server.stored.size).toBe(20);
    expect(app.engine.status().paused).toBeNull();
  });

  it('that names no time is left alone for thirty seconds, also by an app that starts again', async () => {
    const { phone, server, clock, app } = await appWith(2);
    server.refused.set(ANNA, [503, 'try_later']);
    await app.triggers.syncNow();
    await app.pass(10 * SECOND);
    expect(() => app.end()).toThrow(Killed);
    server.refused.clear();
    server.requests.length = 0;
    const next = await openSendingApp({ phone, server, clock });
    await next.pass(19 * SECOND);
    expect(server.requests).toEqual([]);
    expect(next.engine.status()).toMatchObject({ paused: 'server_busy', waiting: 2 });
    await next.pass(SECOND);
    expect(next.engine.status()).toMatchObject({ paused: null, waiting: 0 });
  });

  it('is left alone by whoever signs in next, too', async () => {
    const { server, app, ids } = await appWith(2);
    server.refused.set(ANNA, [503, 'try_later', 90]);
    await app.triggers.syncNow();
    server.refused.clear();
    server.requests.length = 0;
    await app.signIn(BINA);
    const binas = await app.save(1);
    await app.pass(89 * SECOND);
    expect(server.requests).toEqual([]);
    expect(app.engine.status()).toMatchObject({ paused: 'server_busy', waiting: 1 });
    await app.pass(SECOND);
    expect(app.engine.status()).toMatchObject({ paused: null, waiting: 0 });
    expect([...server.stored.keys()]).toEqual([...binas, ...ids]);
  });

  it('gets what it had no time for after all the others, so that these hold back none', async () => {
    const { server, app, ids } = await appWith(45);
    // The oldest twenty are more than it can do, whenever they come.
    const heavy = new Set(ids.slice(0, 20));
    server.instead = ({ record_id }) =>
      heavy.has(record_id) ? { answer: 'try_later', reason: 'busy' } : null;
    await app.triggers.syncNow();
    expect(sizes(server)).toEqual([20]);
    await app.pass(30 * SECOND);
    expect(sizes(server)).toEqual([20, 20, 5, 20]);
    expect(await app.records().countByState()).toMatchObject({ saved: 20, received: 25 });
  });
});

it('a server that takes less in one request than the phone thinks gets half as many each time', async () => {
  const { phone, server, app } = await appWith(20);
  server.arriving = () => {
    if ((sizes(server).at(-1) ?? 0) > 5) server.refused.set(ANNA, [413, 'too_large']);
    else server.refused.clear();
  };
  await app.pass(HOUR);
  // Each answer lets the phone try ten again. Of the last ten only five are left.
  expect(sizes(server)).toEqual([20, 10, 5, 10, 5, 10, 5, 5]);
  expect(await app.records().countByState()).toMatchObject({ saved: 0, received: 20 });
  const attempts = await rowsFor(phone, 'sync_attempt');
  expect(new Set(attempts.map((row) => row['consecutive_failures']))).toEqual(new Set([0]));
});

describe('a link that is too slow', () => {
  it('gets half as many each time, down to one, and four answers bring back the twenty', async () => {
    let most = 20;
    const asked: number[] = [];
    const { phone, server, clock, app } = await appWith(60, {
      through: (send) => (member, way, items, signal) => {
        asked.push(items.length);
        const isInTime = items.length <= most;
        return isInTime
          ? send(member, way, items, signal)
          : Promise.reject(new NoAnswer('too_slow'));
      },
    });
    most = 0;
    asked.length = 0;
    for (let time = 0; time < 4; time += 1) await app.triggers.syncNow();
    expect(asked).toEqual([20, 10, 5, 2]);
    expect(app.engine.status()).toMatchObject({ batchSize: 1, paused: 'no_network' });
    // Each run took others than those that the one before could do nothing for.
    const attempts = await rowsFor(phone, 'sync_attempt');
    expect(attempts.map((row) => row['consecutive_failures'])).toEqual(Array(37).fill(0));

    // The next start of the app still knows how little the link carries.
    expect(() => app.end()).toThrow(Killed);
    asked.length = 0;
    const next = await openSendingApp({
      ...{ phone, server, clock },
      through: (send) => (member, way, items, signal) => {
        asked.push(items.length);
        return send(member, way, items, signal);
      },
    });
    expect(asked.slice(0, 4)).toEqual([1, 2, 5, 10]);
    expect(Math.max(...asked)).toBe(20);
    expect(next.engine.status()).toMatchObject({ batchSize: 20, waiting: 0 });
    expect(server.stored.size).toBe(60);
  });
});
