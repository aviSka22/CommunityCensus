/** @jest-environment node */
import { chance as chanceOf } from '@/services/record-store/testing';

import { createScheduler, type EngineClock, type Scheduler } from './scheduler';
import { TestClock } from './testing';

const SECOND = 1000;
const HOUR = 3600 * SECOND;
const now = () => Promise.resolve();

/** A scheduler on a clock of its own. Every run is written down, by the seconds that went by. */
function phone({ chance = (): number => 0, isOpen = true, fails = true } = {}) {
  const clock = new TestClock();
  const runs: number[] = [];
  const scheduler: Scheduler = createScheduler({
    ...{ clock, chance },
    act() {
      runs.push(clock.elapsed() / SECOND);
      if (fails) scheduler.failed(null);
    },
  });
  scheduler.open(isOpen);
  return { clock, runs, scheduler, pass: (seconds: number) => clock.pass(seconds * SECOND, now) };
}
const gaps = (runs: readonly number[]) => runs.map((at, index) => at - (runs[index - 1] ?? 0));

describe('after a run that failed', () => {
  it.each([0, 0.5, 0.999])(
    'the next ones wait 30, 120, 600 and then 3,600 seconds, and %s of a fifth more',
    async (part) => {
      const { scheduler, runs, pass } = phone({ chance: () => part });
      scheduler.failed(null);
      await pass(5 * 3600);
      const waits = gaps(runs).slice(0, 5);
      const planned = [30, 120, 600, 3600, 3600].map((wait) => wait * (1 + part / 5));
      expect(waits.map((wait) => wait.toFixed(6))).toEqual(planned.map((wait) => wait.toFixed(6)));
    },
  );

  it('the first wait comes again once something got through', async () => {
    const { scheduler, runs, pass } = phone();
    scheduler.failed(null);
    await pass(200);
    expect(scheduler.waited().step).toBe(3);
    scheduler.beginAgain();
    scheduler.failed(null);
    await pass(30);
    expect(gaps(runs)).toEqual([30, 120, 80]);
  });

  it('nothing comes by itself once all are sent', async () => {
    const { scheduler, runs, pass } = phone();
    scheduler.failed(null);
    scheduler.rest();
    expect(scheduler.nextAt()).toBeNull();
    await pass(4 * 3600);
    expect(runs).toEqual([]);
  });

  it('a change of the clock neither starts a run nor puts one off', async () => {
    for (const time of ['2024-03-08T06:00:00Z', '2027-04-07T06:00:00Z']) {
      const { clock, scheduler, runs, pass } = phone();
      scheduler.failed(null);
      await pass(10);
      clock.set(time);
      await pass(19.9);
      expect(runs).toEqual([]);
      await pass(0.1);
      expect(runs).toEqual([30]);
    }
  });

  it('no timer runs while the app is not open. What came due meanwhile comes at once', async () => {
    const { scheduler, runs, pass } = phone({ isOpen: false });
    scheduler.failed(null);
    await pass(3600);
    expect(runs).toEqual([]);
    scheduler.open(true);
    await pass(0);
    expect(runs).toEqual([3600]);
    scheduler.open(false);
    await pass(3600);
    expect(runs).toEqual([3600]);
  });

  it('a timer that has rung is over, and what comes after it is a wait of its own', async () => {
    const { scheduler, runs, pass } = phone({ fails: false });
    scheduler.failed(null);
    await pass(30);
    expect([runs, scheduler.nextAt()]).toEqual([[30], null]);
    // The phone itself has ended the run that came of it.
    scheduler.stopped();
    await pass(30);
    expect(runs).toEqual([30, 60]);
  });

  it('a timer that rings too early is set again for the rest', () => {
    const asked: number[] = [];
    let elapsed = 0;
    let ring = (): void => undefined;
    const clock: EngineClock = {
      now: () => new Date('2027-03-08T06:00:00Z'),
      elapsed: () => elapsed,
      after(milliseconds, act) {
        asked.push(milliseconds);
        ring = act;
        return () => undefined;
      },
    };
    const act = jest.fn();
    const scheduler = createScheduler({ clock, chance: () => 0, act });
    scheduler.open(true);
    scheduler.failed(null);
    // An iPhone goes by its clock, and somebody has put that forward.
    elapsed = 4 * SECOND;
    ring();
    expect(asked).toEqual([30 * SECOND, 26 * SECOND]);
    expect(act).not.toHaveBeenCalled();
    elapsed = 30 * SECOND;
    ring();
    expect(act).toHaveBeenCalledTimes(1);
  });
});

describe('a busy server', () => {
  it('is left alone for as long as it asked, and a run comes after it', async () => {
    const { scheduler, runs, pass } = phone({ fails: false });
    scheduler.failed(90);
    await pass(89.9);
    expect(scheduler.isHeld()).toBe(true);
    expect(runs).toEqual([]);
    await pass(0.1);
    expect(scheduler.isHeld()).toBe(false);
    expect(runs).toEqual([90]);
  });

  it('holds back no run for longer than it asked, though the next one comes later', async () => {
    const { scheduler, runs, pass } = phone({ fails: false });
    for (let time = 0; time < 3; time += 1) scheduler.failed(null);
    scheduler.failed(90);
    await pass(90);
    expect(scheduler.isHeld()).toBe(false);
    await pass(3509);
    expect(runs).toEqual([]);
    await pass(1);
    expect(runs).toEqual([3600]);
  });

  it('is asked right after its time where somebody asked for a run in it', async () => {
    const { scheduler, runs, pass } = phone({ fails: false, chance: () => 0.5 });
    for (let time = 0; time < 3; time += 1) scheduler.failed(null);
    scheduler.failed(90);
    await pass(40);
    scheduler.askedWhileHeld();
    await pass(50);
    expect(runs).toEqual([]);
    // With the random part, so that a thousand phones do not come together.
    await pass(5);
    expect(runs).toEqual([95]);
  });

  it('is never left alone for longer than an hour at one time', async () => {
    const { scheduler, runs, pass } = phone({ fails: false });
    scheduler.failed(1e9);
    await pass(3600);
    expect(scheduler.isHeld()).toBe(false);
    expect(runs).toEqual([]);
  });

  it('is left alone also by the app that is started next', async () => {
    const before = phone({ fails: false });
    before.scheduler.failed(90);
    await before.pass(50);
    const { step, heldUntil } = before.scheduler.waited();
    expect(heldUntil).toBe('2027-03-08T06:01:30Z');
    const { clock, scheduler, runs, pass } = phone({ fails: false });
    clock.set(before.clock.now().getTime());
    scheduler.goOnFrom({ step, heldUntil });
    expect(scheduler.isHeld()).toBe(true);
    await pass(39);
    expect(runs).toEqual([]);
    await pass(1);
    expect(scheduler.isHeld()).toBe(false);
    expect(runs).toEqual([40]);
    // The waits go on where they were.
    scheduler.failed(null);
    await pass(120);
    expect(gaps(runs)).toEqual([40, 120]);
  });

  it('is asked no moment too early by the app that is started next', async () => {
    const before = phone();
    before.clock.set('2027-03-08T06:00:00.400Z');
    before.scheduler.failed(3600);
    const { clock, scheduler, runs, pass } = phone({ fails: false });
    clock.set('2027-03-08T06:00:00.500Z');
    scheduler.goOnFrom(before.scheduler.waited());
    await pass(3599.8);
    expect(scheduler.isHeld()).toBe(true);
    await pass(1);
    expect(scheduler.isHeld()).toBe(false);
    expect(runs).toHaveLength(1);
  });

  it.each([
    ['is over', '2027-03-08T05:59:00Z'],
    ['was written before the clock went back', '2027-03-09T06:00:00Z'],
    ['says nothing', 'soon'],
  ])('holds back nothing by an end that %s', (_what, heldUntil) => {
    const { scheduler } = phone();
    scheduler.goOnFrom({ step: 2, heldUntil });
    expect(scheduler.isHeld()).toBe(false);
    expect(scheduler.nextAt()).toBeNull();
    expect(scheduler.waited()).toEqual({ step: 2, heldUntil: null });
  });
});

describe('a run at a time of its own', () => {
  it('comes then, if none comes sooner', async () => {
    const { scheduler, runs, pass } = phone({ fails: false });
    scheduler.comeAt('2027-03-08T07:00:00Z');
    expect(scheduler.nextAt()).toBe('2027-03-08T07:00:00Z');
    scheduler.comeAt('2027-03-08T06:20:00Z');
    scheduler.comeAt('2027-03-08T06:40:00Z');
    await pass(3600);
    expect(runs).toEqual([20 * 60]);
  });

  it('comes at once where that time is over', async () => {
    const { scheduler, runs, pass } = phone({ fails: false });
    scheduler.comeAt('2027-03-08T05:00:00Z');
    await pass(0);
    expect(runs).toEqual([0]);
  });
});

it('a thousand phones do not come back together after an outage of half an hour', async () => {
  const returns: number[] = [];
  for (let one = 1; one <= 1000; one += 1) {
    const pick = chanceOf(one);
    const parts = Array.from({ length: 1000 }, (_, at) => at / 1000);
    const clock = new TestClock();
    let isBack = false;
    const scheduler: Scheduler = createScheduler({
      ...{ clock, chance: () => pick(parts) },
      act() {
        if (clock.elapsed() < HOUR / 2) return scheduler.failed(null);
        isBack = true;
        returns.push(clock.elapsed() / SECOND);
      },
    });
    scheduler.open(true);
    // All of them lost the server in the same moment, which is the worst case.
    scheduler.failed(null);
    while (!isBack) await clock.pass(HOUR, now);
  }
  returns.sort((some, more) => some - more);
  const inOneSecond = returns.map(
    (from, at) => returns.slice(at).filter((time) => time < from + 1).length,
  );
  expect(returns).toHaveLength(1000);
  expect(Math.max(...inOneSecond)).toBeLessThanOrEqual(100);
});
