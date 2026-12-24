/** When the next run comes, while the server is away, is busy, or refuses one household. */
import assert from 'node:assert/strict';
import test from 'node:test';

import type { Trigger } from '@/services/sync/events';
import { createScheduler } from '@/services/sync/scheduler';
import { TestClock } from '@/services/sync/testing';

import type { Row } from '../runner/files';
import { HOUSEHOLDS_20 } from '../runner/households';
import { batchesIn, TestPhone } from '../runner/phone';
import { bringBack, takeAway } from '../runner/stack';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const DAY = 24 * 60 * MINUTE;
/** With its random part, no wait of the engine is longer. */
const LONGEST_WAIT = 72 * MINUTE;

/** The runs of this phone from here on: what each came from, and when. */
function runsOf(phone: TestPhone) {
  const runs: { readonly trigger: Trigger; readonly at: number }[] = [];
  phone.app.engine.subscribe((event) => {
    if (event?.kind !== 'run_started') return;
    runs.push({ trigger: event.trigger, at: phone.clock.elapsed() / SECOND });
  });
  return runs;
}
const between = (value: number, least: number, most: number, what: string) =>
  assert.ok(value >= least && value <= most, `${what}: ${value} is not in ${least} to ${most}`);

test('retry-schedule', async (t) => {
  const phone = await TestPhone.with(HOUSEHOLDS_20.slice(0, 3));
  const runs = runsOf(phone);
  takeAway('stop');
  try {
    await phone.comesToFront();
    await phone.pass(10_000 * SECOND);
  } finally {
    await bringBack();
  }
  const waits = runs.slice(1).map(({ at }, before) => at - (runs[before]?.at ?? 0));
  t.diagnostic(`it waited ${waits.map((wait) => wait.toFixed(1)).join(', ')} seconds`);
  assert.equal(waits.length, 5);
  for (const [at, least] of [30, 120, 600, 3600, 3600].entries()) {
    between(waits[at] ?? 0, least, least * 1.2, `wait ${at + 1}`);
  }
  await phone.mustHold({ saved: 3, onServer: 0 });
  await phone.pass(LONGEST_WAIT);
  await phone.mustHold({ received: 3, onServer: 3 });
});

/** The server is away for half an hour, and all of them had asked it at the same moment. */
test('return-spread', async (t) => {
  const PHONES = 1000;
  const AWAY = 30 * MINUTE;
  const returned: number[] = [];
  const phones = Array.from({ length: PHONES }, async () => {
    const clock = new TestClock();
    const ask = () => {
      if (clock.elapsed() >= AWAY) returned.push(clock.elapsed());
      else scheduler.failed(null);
    };
    const scheduler = createScheduler({ clock, chance: Math.random, act: ask });
    scheduler.open(true);
    ask();
    await clock.pass(AWAY + LONGEST_WAIT, () => Promise.resolve());
  });
  await Promise.all(phones);
  assert.equal(returned.length, PHONES);
  const inTheSecondFrom = (from: number) =>
    returned.filter((at) => at >= from && at < from + SECOND).length;
  const most = Math.max(...returned.map(inTheSecondFrom));
  t.diagnostic(`at most ${most} of ${PHONES} came back within one second`);
  assert.ok(most <= PHONES / 10);
});

test('sync-now-and-network-change', async (t) => {
  for (const what of ['sync_now', 'network'] as const) {
    await t.test(what, async () => {
      const phone = await TestPhone.with(HOUSEHOLDS_20.slice(0, 3));
      phone.network = () => 'no-connection';
      const runs = runsOf(phone);
      await phone.comesToFront();
      // The first two waits are over, and the third is ten minutes long.
      await phone.pass(3 * MINUTE);
      assert.equal(runs.length, 3);
      await phone.pass(MINUTE);
      assert.equal(runs.length, 3);

      const now = phone.clock.elapsed() / SECOND;
      if (what === 'network') await phone.networkChanges();
      else await phone.app.triggers.syncNow();
      assert.deepEqual(runs[3], { trigger: what, at: now });
      await phone.pass(MINUTE);
      assert.equal(runs[4]?.trigger, 'timer');
      between((runs[4]?.at ?? 0) - now, 30, 36, 'the first wait again');

      phone.network = () => null;
      await phone.pass(3 * MINUTE);
      await phone.mustHold({ received: 3, onServer: 3 });
    });
  }
});

test('stuck-after-five', async () => {
  const phone = await TestPhone.with(HOUSEHOLDS_20);
  const [, , , bad = ''] = phone.saved;
  await phone.serverFails({
    ...{ name: 'item_try_later', count: 8 },
    ...{ record_ids: [bad], reason: 'hash_mismatch' },
  });
  const about = async () => {
    const { records, attempts } = await phone.rows();
    const { state, stuck } = records.find(({ id }) => id === bad) ?? {};
    const tried = attempts.find(({ record_id }) => record_id === bad);
    return { state, stuck, failures: tried?.['consecutive_failures'] };
  };
  for (let failures = 1; failures <= 5; failures += 1) {
    const { answers } = await phone.sync();
    assert.deepEqual(answers, failures === 1 ? { received: 19, try_later: 1 } : { try_later: 1 });
    assert.deepEqual(await about(), { state: 'saved', stuck: failures === 5 ? 1 : 0, failures });
  }

  // From here on it goes once an hour, whatever asks for a run before that. The last one is taken.
  await phone.comesToFront();
  for (const failures of [6, 7, 8, 0]) {
    const before = batchesIn(phone.exchanges).length;
    await phone.pass(59 * MINUTE);
    await phone.app.triggers.syncNow();
    assert.equal(batchesIn(phone.exchanges).length, before);
    await phone.pass(MINUTE + SECOND);
    assert.equal(batchesIn(phone.exchanges).length, before + 1);
    const [state, stuck] = failures === 0 ? ['received', 0] : ['saved', 1];
    assert.deepEqual(await about(), { state, stuck, failures });
  }
  await phone.mustHold({ received: 20, onServer: 20 });
});

/** The server's word, whatever it is set to here. */
const ASKS_FOR = 90;
const saysHowLong = (reply: string) =>
  reply.replaceAll(/"retry_after_seconds":\d+/g, `"retry_after_seconds":${ASKS_FOR}`);

test('busy-is-the-server', async (t) => {
  const RUNS = 6;
  const cases = { 'for one of 20 households': 1, 'for all of them': 20 } as const;
  for (const [name, refused] of Object.entries(cases)) {
    await t.test(name, async (t) => {
      const phone = await TestPhone.with(HOUSEHOLDS_20);
      phone.onTheWayBack = saysHowLong;
      await phone.serverFails({
        ...{ name: 'item_try_later', count: RUNS },
        ...{ record_ids: phone.saved.slice(0, refused), reason: 'busy' },
      });
      const { engine, triggers } = phone.app;
      const requests: number[] = [];
      const asked = () => batchesIn(phone.exchanges);
      phone.network = ({ path }) => {
        if (path === '/v1/sync/batch') requests.push(phone.clock.elapsed() / SECOND);
        return null;
      };

      await phone.comesToFront();
      const askForRuns = async () => {
        await triggers.syncNow();
        await phone.networkChanges();
        await triggers.onPush();
        await phone.leave();
        await phone.comesToFront();
      };
      for (let run = 1; run <= RUNS; run += 1) {
        assert.equal(asked().at(-1)?.ids.length, run === 1 ? 20 : refused);
        const { attempts, records } = await phone.rows();
        const failures = attempts.map((one) => one['consecutive_failures']);
        assert.deepEqual(new Set(failures), new Set([0]));
        assert.ok(records.every(({ stuck }) => stuck === 0));
        assert.equal(engine.status().paused, 'server_busy');
        // Whatever asks for a run in the server's time, none starts, and one comes soon after it.
        for (let waited = 0; asked().length === run; waited += 1) {
          assert.ok(waited <= ASKS_FOR * 1.2, 'no run came');
          if (waited % 20 === 1) await askForRuns();
          await phone.pass(SECOND);
        }
        assert.equal(asked().length, run + 1);
      }
      const waits = requests.slice(1).map((at, before) => at - (requests[before] ?? 0));
      t.diagnostic(`it asked again after ${waits.map((wait) => wait.toFixed(1)).join(', ')} s`);
      assert.equal(waits.length, RUNS);
      assert.ok(Math.min(...waits) >= ASKS_FOR);
      await phone.mustHold({ received: 20, onServer: 20 });
    });
  }
});

/** While five wait for the next try and five more are saved by the new time. */
test('clock-jump', async (t) => {
  const cases = { 'a day back': -DAY, 'three years back': -1095 * DAY, 'thirty days on': 30 * DAY };
  for (const [name, by] of Object.entries(cases)) {
    await t.test(name, async () => {
      const phone = await TestPhone.with(HOUSEHOLDS_20.slice(0, 5));
      const runs = runsOf(phone);
      phone.faults.push('cut-before-reply');
      await phone.comesToFront();
      phone.clock.set(phone.clock.now().getTime() + by);
      const jumpedAt = Date.now();
      // The wait is as long as without the jump: it goes by the time since the phone was started.
      for (const second of Array.from({ length: 36 }, (_, before) => before + 1)) {
        await phone.pass(SECOND);
        assert.ok(runs.length === 1 || second >= 30, `a run came after ${second} seconds`);
      }
      assert.equal(runs.length, 2);
      await phone.save(HOUSEHOLDS_20.slice(5, 10));
      await phone.quiet();
      await phone.mustHold({ received: 10, onServer: 10 });

      // Each side has its own time: the bytes that of the phone, and the receipt the server's.
      const { revisions, receipts } = await phone.rows();
      const timeIn = (rows: readonly Row[], id: string, name: string) =>
        Date.parse(String(rows.find((row) => row['record_id'] === id)?.[name]));
      for (const id of phone.saved.slice(5)) {
        const byPhone = timeIn(revisions, id, 'saved_at');
        between(byPhone - jumpedAt - by, -MINUTE, MINUTE, 'the time of the phone');
        const byServer = timeIn(receipts, id, 'server_time');
        between(byServer - jumpedAt, -MINUTE, MINUTE, 'the time of the server');
      }
    });
  }
});

test('server-down-30-minutes', async () => {
  const phone = await TestPhone.with([]);
  await phone.comesToFront();
  takeAway('stop');
  try {
    for (const household of HOUSEHOLDS_20) {
      await phone.save([household]);
      await phone.pass(90 * SECOND);
    }
  } finally {
    await bringBack();
  }
  await phone.mustHold({ saved: 20, onServer: 0 });
  await phone.pass(LONGEST_WAIT);
  await phone.mustHold({ received: 20, onServer: 20 });
});
