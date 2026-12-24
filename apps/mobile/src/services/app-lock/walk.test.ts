/** @jest-environment node */
import { ANNA, BELA, Phone, sentCode, signedIn } from '@/dev/phone';
import { chance } from '@/services/record-store/testing';
import { failing } from '@/storage/node/phone';

import { OPEN_MS, type PinAnswer } from './app-lock';
import { lockWorld, startLock } from './testing';
import { LAST_TRY, waitAfter } from './tries';

/** So many walks, and so many acts in each of them. */
const WALKS = 200;
const ACTS = 80;

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const settle = () => new Promise<void>((done) => setImmediate(done));

const WAYS = [
  ...['wrong', 'wrong', 'wrong', 'again and again', 'again and again', 'right', 'right'],
  ...['wait', 'wait', 'wait', 'a while'],
  ...['the clock is set', 'the app ends', 'the phone restarts', 'the wait is sat out'],
  ...['forget', 'sign in', 'someone else signs in', 'choose', 'full', 'full after the try'],
  ...['silent', 'a screen lock comes', 'the finger'],
] as const;

/** What all walks have come by. A walk that never meets a trouble proves nothing of it. */
const met = { compared: 0, waited: 0, last: 0, restarts: 0, codes: 0, opened: 0, closed: 0 };

/**
 * Anna's phone, and a hand that keeps an account of its own: how many wrong tries were compared
 * since the last right one, and how long the phone has truly been awake since the newest.
 */
async function walk(seed: number) {
  const pick = chance(seed);
  const world = lockWorld(new Phone());
  const { phone, clock, lockOfPhone } = world;
  lockOfPhone.hasLock = false;
  const signIn = async (mobile: string, member: string) => {
    phone.replies = [sentCode, signedIn(member)];
    await app.auth.requestCode(mobile);
    await app.auth.verifyCode('123456');
  };
  let app = await startLock(world);
  await signIn(ANNA, 'anna');
  (await app.lock.setPin('4071'))();

  /** Null: Anna is to choose one. */
  let pin: string | null = '4071';
  let wrong = 0;
  let sinceTry = Infinity;
  let sinceBoot = HOUR;
  /** Awake since the last unlock, and whether the clock was set since. */
  let unlocked: { ago: number; wasClockSet: boolean } | null = { ago: 0, wasClockSet: false };
  let isForgetting = false;
  const story: string[] = [];

  const pass = async (milliseconds: number) => {
    await clock.pass(milliseconds, settle);
    sinceTry += milliseconds;
    sinceBoot += milliseconds;
    if (unlocked !== null) unlocked.ago += milliseconds;
  };
  const restart = async () => {
    app = await startLock(world);
    [unlocked, isForgetting] = [null, false];
  };
  const signsIn = () => {
    if (pin !== null && (isForgetting || wrong >= LAST_TRY)) pin = null;
    [wrong, isForgetting] = [0, false];
    met.codes += 1;
  };

  /** How many wrong tries the phone has written down. */
  const written = () =>
    (JSON.parse(phone.keys.get('pin.anna') ?? '') as { held: { wrongTries: number } }).held
      .wrongTries;

  /** One try, and what it must have come to by the account of the hand. */
  async function type(digits: string) {
    if (pin === null) {
      await expect(app.lock.checkPin(digits)).rejects.toThrow('no PIN');
      return;
    }
    const whole = waitAfter(wrong) * SECOND;
    // After a restart the wait has begun anew, so only the time since then counts.
    const left = whole - Math.min(sinceTry, sinceBoot);
    const said: PinAnswer = await app.lock.checkPin(digits);
    if (wrong >= LAST_TRY) {
      expect(said).toBe('otp_only');
      met.last += 1;
      return;
    }
    if (said !== 'right' && written() === wrong) {
      // Nothing was compared. The wait is never shorter than what is truly left of it.
      const waits = typeof said === 'object' ? said.waitSeconds * SECOND : NaN;
      expect(waits).toBeGreaterThanOrEqual(left);
      expect(waits).toBeLessThanOrEqual(whole);
      // It lasts longer only where the phone was started anew, for it cannot know of every time.
      if (left <= 0) expect(sinceBoot).toBeLessThan(sinceTry);
      met.waited += 1;
      return;
    }
    expect(left).toBeLessThanOrEqual(0);
    met.compared += 1;
    if (digits === pin) {
      expect(said).toBe('right');
      [wrong, isForgetting, unlocked] = [0, false, { ago: 0, wasClockSet: false }];
      return;
    }
    wrong += 1;
    sinceTry = 0;
    const next = waitAfter(wrong);
    expect(said).toEqual(
      wrong >= LAST_TRY ? 'otp_only' : next === 0 ? 'wrong' : { waitSeconds: next },
    );
  }

  const acts: Readonly<Record<(typeof WAYS)[number], () => Promise<unknown>>> = {
    wrong: () => type('0000'),
    async 'again and again'() {
      for (let left = pick([2, 4, 6]); left > 0; left -= 1) {
        await pass(waitAfter(wrong) * SECOND);
        await type('0000');
      }
    },
    right: () => type(pin ?? '4071'),
    wait: () => pass(pick([1, 10, 29, 31, 61]) * SECOND),
    'a while': () => pass(pick([5, 14, 16, 31, 600]) * MINUTE),
    'the wait is sat out': () => pass(waitAfter(wrong) * SECOND),
    async 'the clock is set'() {
      clock.set(clock.now().getTime() + pick([-400, -24, -1, 1, 24, 9000]) * HOUR);
      if (unlocked !== null) unlocked.wasClockSet = true;
      world.front.become(true);
    },
    'the app ends': restart,
    async 'the phone restarts'() {
      const ago = pick([5, 20, 90]) * SECOND;
      clock.restart(ago);
      sinceTry += ago;
      sinceBoot = ago;
      met.restarts += 1;
      await restart();
    },
    async forget() {
      app.lock.forget();
      isForgetting = true;
    },
    async 'sign in'() {
      await signIn(ANNA, 'anna');
      signsIn();
    },
    async 'someone else signs in'() {
      await signIn(BELA, 'bela');
      [unlocked, isForgetting] = [null, false];
      expect(app.lock.isOpen()).toBe(false);
      await signIn(ANNA, 'anna');
      signsIn();
    },
    async choose() {
      const next = pick(['1111', '2580', '4071']);
      if (pin !== null && !app.lock.isOpen()) {
        await expect(app.lock.setPin(next)).rejects.toThrow('comes first');
        return;
      }
      (await app.lock.setPin(next))();
      [pin, wrong, unlocked] = [next, 0, { ago: 0, wasClockSet: false }];
    },
    /** Nothing can be written: no try is compared, so none is lost and none is given away. */
    async full() {
      if (pin === null || wrong >= LAST_TRY || (await app.lock.look()).by !== 'pin') return;
      phone.disk.fault = failing(/^key! pin\./, 13);
      const said = await app.lock.checkPin(pin).catch(() => 'nothing');
      phone.disk.fault = () => undefined;
      if (typeof said === 'string') expect(said).toBe('nothing');
    },
    /** The try is written down, and then nothing more: the right one opens and still counts. */
    async 'full after the try'() {
      if (pin === null || Math.min(sinceTry, sinceBoot) < waitAfter(wrong) * SECOND) return;
      if (wrong >= LAST_TRY || lockOfPhone.hasLock) return;
      let writes = 0;
      phone.disk.fault = (step) => {
        if (step.startsWith('key! pin.') && (writes += 1) > 1) throw new Error('full');
      };
      const said = await app.lock.checkPin(pin);
      phone.disk.fault = () => undefined;
      if (typeof said === 'object') return;
      expect(said).toBe('right');
      [wrong, sinceTry, isForgetting] = [wrong + 1, 0, false];
      unlocked = { ago: 0, wasClockSet: false };
    },
    async silent() {
      phone.disk.fault = failing(/^key\? pin\./);
      if (!lockOfPhone.hasLock) await expect(app.lock.look()).rejects.toThrow();
      await expect(app.lock.checkPin(pin ?? '4071')).rejects.toThrow();
      phone.disk.fault = () => undefined;
    },
    async 'a screen lock comes'() {
      lockOfPhone.hasLock = !lockOfPhone.hasLock;
    },
    async 'the finger'() {
      const answer = pick(['right', 'left', 'failed'] as const);
      lockOfPhone.answer = () => Promise.resolve(answer);
      // The last question was long ago.
      await pass(4 * SECOND);
      expect(await app.lock.askPhone({ words: 'Unlock', cancel: 'Cancel' })).toBe(answer);
      if (answer === 'right') unlocked = { ago: 0, wasClockSet: false };
    },
  };

  /** Everything on the phone but the entry of the PIN, and what a sign-in writes. */
  const others = () =>
    JSON.stringify([...phone.keys].filter(([name]) => !/^(pin|session)\./.test(name)));

  for (let at = 0; at < ACTS; at += 1) {
    const way = pick(WAYS);
    story.push(way);
    const before = others();
    try {
      await acts[way]();
      if (!/sign/.test(way)) expect(others()).toBe(before);
      const isOpen = app.lock.isOpen();
      met[isOpen ? 'opened' : 'closed'] += 1;
      if (isOpen) expect(unlocked?.ago).toBeLessThan(OPEN_MS);
      else if (unlocked?.wasClockSet === false) {
        expect(unlocked.ago).toBeGreaterThanOrEqual(OPEN_MS);
      }
      if (lockOfPhone.hasLock) expect(await app.lock.look()).toEqual({ by: 'phone' });
      else if (pin === null) expect(await app.lock.look()).toEqual({ by: 'new_pin', length: 4 });
      else expect((await app.lock.look()).by).toBe(wrong >= LAST_TRY ? 'code' : 'pin');
    } catch (error) {
      throw new Error(`Walk ${seed}: ${story.join(', ')}\n${String(error)}`, { cause: error });
    }
  }
  app.stop();
}

describe('whatever comes, in any order', () => {
  it.each(Array.from({ length: WALKS / 10 }, (_, at) => at * 10 + 1))(
    'no try is given away and no PIN is lost: walks %s and the nine after it',
    async (first) => {
      for (let seed = first; seed < first + 10; seed += 1) await walk(seed);
    },
  );

  it('the walks have come by all of it', () => {
    const rare = Object.entries(met).filter(([, times]) => times < WALKS / 2);
    expect(rare).toEqual([]);
  });
});
