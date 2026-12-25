/** @jest-environment node */
import { createHash } from 'node:crypto';

import { ANNA, BELA, Phone, sentCode, signedIn } from '@/dev/phone';
import { nodeRandom } from '@/storage/node';
import { failing } from '@/storage/node/phone';

import { OPEN_MS } from './app-lock';
import { requiredPinLength } from './pin';
import { lockWorld, startLock, type LockWorld } from './testing';
import { waitAfter } from './tries';

type Started = Awaited<ReturnType<typeof startLock>>;
const QUESTION = { words: 'Unlock', cancel: 'Cancel' };
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const DAY = 24 * 60 * MINUTE;
const settle = () => new Promise<void>((done) => setImmediate(done));

async function signIn({ phone }: LockWorld, { auth }: Started, mobile = ANNA, member = 'anna') {
  phone.replies = [sentCode, signedIn(member)];
  await auth.requestCode(mobile);
  await auth.verifyCode('123456');
}

/** Anna is signed in on a phone that has no screen lock. She has chosen no PIN yet. */
async function withoutPin(roles: readonly string[] = []) {
  const world = lockWorld(new Phone());
  world.lockOfPhone.hasLock = false;
  world.roles = roles;
  const app = await startLock(world);
  await signIn(world, app);
  return { world, app };
}
/** She has chosen one, and the app was started again since. */
async function withPin(pin = '4071', roles: readonly string[] = []) {
  const { world, app } = await withoutPin(roles);
  await app.lock.setPin(pin);
  return { world, app: await startLock(world) };
}

/** The entry as the phone holds it. */
const held = ({ phone }: LockWorld, member = 'anna') =>
  (JSON.parse(phone.keys.get(`pin.${member}`) ?? 'null') as { held: object } | null)?.held;

/** So many wrong tries, each after its wait. */
async function tryWrong(world: LockWorld, { lock }: Started, times: number) {
  const answers: unknown[] = [];
  for (let at = 0; at < times; at += 1) {
    answers.push(await lock.checkPin('9999'));
    const last = answers.at(-1);
    if (typeof last === 'object' && last !== null && 'waitSeconds' in last) {
      await world.clock.pass(Number(last.waitSeconds) * SECOND, settle);
    }
  }
  return answers;
}

describe('the length of the PIN', () => {
  it.each(['owner', 'super_admin', 'admin', 'data_team'])('is 6 digits for %s', (role) => {
    expect(requiredPinLength([role])).toBe(6);
    expect(requiredPinLength(['sanchalaka', role])).toBe(6);
  });

  it.each([[[]], [['sanchalaka']], [['hobli_leader', 'taluk_leader']]])(
    'is 4 digits for %j',
    (roles) => expect(requiredPinLength(roles)).toBe(4),
  );
});

describe('the PIN of the app', () => {
  it.each([
    ['4 digits', '4071', []],
    ['6 digits', '407193', ['admin']],
  ])('of %s is set, compared and changed', async (_what, pin, roles) => {
    const { lock } = (await withPin(pin, roles)).app;
    expect(lock.pinLength()).toBe(pin.length);
    expect(lock.isOpen()).toBe(false);
    expect(await lock.look()).toEqual({ by: 'pin', length: pin.length, waitSeconds: 0 });
    expect(await lock.checkPin([...pin].reverse().join(''))).toBe('wrong');
    expect(lock.isOpen()).toBe(false);
    expect(await lock.checkPin(pin)).toBe('right');
    expect(lock.isOpen()).toBe(true);
    const other = pin.replace('4', '5');
    (await lock.setPin(other))();
    expect(await lock.checkPin(pin)).toBe('wrong');
    expect(await lock.checkPin(other)).toBe('right');
  });

  it('stands nowhere on the phone, and each one has a salt of its own', async () => {
    const { world } = await withoutPin();
    // The same bytes each time, or by chance the digits could stand in them.
    const bytes = (count: number) => new Uint8Array(count).fill(0xab);
    const { lock } = await startLock(world, undefined, { ...nodeRandom, bytes });
    await lock.setPin('4071');
    await lock.checkPin('4071');
    // Of the salt and the PIN together, or the same PIN would look the same on every phone.
    const salt = 'ab'.repeat(32);
    expect(held(world)).toEqual({
      salt,
      hash: createHash('sha256').update(`${salt}4071`).digest('hex'),
      length: 4,
      wrongTries: 0,
      triedAt: expect.any(Number) as number,
      isForgotten: false,
    });
    expect([...world.phone.keys.values()].join()).not.toContain('4071');

    const [one, other] = [(await withPin()).world, (await withPin()).world];
    const salts = [one, other].map((phone) => (held(phone) as { salt: string }).salt);
    expect(new Set(salts).size).toBe(2);
  });

  it('is not chosen anew by whoever holds the phone, but by who has entered the old one', async () => {
    const { lock } = (await withPin()).app;
    await expect(lock.setPin('1111')).rejects.toThrow('comes first');
    expect(await lock.checkPin('4071')).toBe('right');
    await lock.setPin('1111');
    expect(await lock.checkPin('1111')).toBe('right');
  });

  it('opens the places once its member has read that it is set, and for no longer than else', async () => {
    const { world, app } = await withoutPin();
    const goOn = await app.lock.setPin('4071');
    expect(app.lock.isOpen()).toBe(false);
    await world.clock.pass(10 * MINUTE, settle);
    goOn();
    expect(app.lock.isOpen()).toBe(true);
    await world.clock.pass(5 * MINUTE, settle);
    expect(app.lock.isOpen()).toBe(false);
    // Whoever takes the phone after that enters the PIN.
    goOn();
    expect(app.lock.isOpen()).toBe(false);
    expect(await app.lock.look()).toMatchObject({ by: 'pin' });
  });

  it.each(['407', '40711', '40a1', ''])('is never %j', async (pin) => {
    const { app, world } = await withoutPin();
    await expect(app.lock.setPin(pin)).rejects.toThrow('no PIN');
    expect(held(world)).toBeUndefined();
  });

  it('is chosen at the first place that needs it, and counts for this member alone', async () => {
    const { world, app } = await withoutPin();
    expect(await app.lock.look()).toEqual({ by: 'new_pin' });
    await expect(app.lock.checkPin('4071')).rejects.toThrow('no PIN');
    (await app.lock.setPin('4071'))();
    expect(app.lock.isOpen()).toBe(true);
    await signIn(world, app, BELA, 'bela');
    expect(await app.lock.look()).toEqual({ by: 'new_pin' });
  });

  it('is asked for only where the phone has no screen lock', async () => {
    const { world, app } = await withPin();
    world.lockOfPhone.hasLock = true;
    expect(await app.lock.look()).toEqual({ by: 'phone' });
    world.lockOfPhone.hasLock = false;
    expect(await app.lock.look()).toMatchObject({ by: 'pin' });
  });
});

describe('wrong tries', () => {
  it('bring no wait up to the fourth, then one that grows, and after the tenth only a code', async () => {
    const { world, app } = await withPin();
    expect(await tryWrong(world, app, 10)).toEqual([
      ...['wrong', 'wrong', 'wrong', 'wrong'],
      ...[30, 60, 300, 900, 1800].map((waitSeconds) => ({ waitSeconds })),
      'otp_only',
    ]);
    expect(await app.lock.look()).toEqual({ by: 'code' });
    // The right one opens nothing any more, and no time does.
    await world.clock.pass(DAY, settle);
    expect(await app.lock.checkPin('4071')).toBe('otp_only');
    expect(app.lock.isOpen()).toBe(false);
  });

  it('have no wait beside those of the stage', () => {
    const waits = Array.from({ length: 13 }, (_, tries) => waitAfter(tries));
    expect(waits).toEqual([0, 0, 0, 0, 0, 30, 60, 300, 900, 1800, 0, 0, 0]);
  });

  it('are forgotten after the right one, also at the last try', async () => {
    const { world, app } = await withPin();
    await tryWrong(world, app, 9);
    expect(await app.lock.checkPin('4071')).toBe('right');
    expect(held(world)).toMatchObject({ wrongTries: 0 });
    expect(await tryWrong(world, app, 4)).toEqual(['wrong', 'wrong', 'wrong', 'wrong']);
  });

  it('are none while the wait runs: nothing is compared, and nothing is counted', async () => {
    const { world, app } = await withPin();
    for (let at = 0; at < 5; at += 1) await app.lock.checkPin('9999');
    await world.clock.pass(29 * SECOND, settle);
    expect(await app.lock.look()).toEqual({ by: 'pin', length: 4, waitSeconds: 1 });
    expect(await app.lock.checkPin('4071')).toEqual({ waitSeconds: 1 });
    expect(app.lock.isOpen()).toBe(false);
    expect(held(world)).toMatchObject({ wrongTries: 5 });
    await world.clock.pass(SECOND, settle);
    expect(await app.lock.look()).toEqual({ by: 'pin', length: 4, waitSeconds: 0 });
    expect(await app.lock.checkPin('4071')).toBe('right');
  });

  it('are waited for however the clock of the phone is set', async () => {
    const { world, app } = await withPin();
    for (let at = 0; at < 5; at += 1) await app.lock.checkPin('9999');
    const now = world.clock.now().getTime();
    for (const set of [now + DAY, now - DAY, now + 400 * DAY]) {
      world.clock.set(set);
      expect(await app.lock.look()).toMatchObject({ waitSeconds: 30 });
      expect((await (await startLock(world)).lock.look()).by).toBe('pin');
      expect(await app.lock.checkPin('4071')).toEqual({ waitSeconds: 30 });
    }
  });

  it('are waited for in full once more after the phone was started anew', async () => {
    const { world, app } = await withPin();
    await tryWrong(world, app, 8);
    await app.lock.checkPin('9999');
    await world.clock.pass(29 * MINUTE, settle);
    expect(await app.lock.look()).toMatchObject({ waitSeconds: 60 });
    // Twenty seconds ago. The wait begins with the phone.
    world.clock.restart(20 * SECOND);
    const { lock } = await startLock(world);
    expect(await lock.look()).toMatchObject({ waitSeconds: 1780 });
    await world.clock.pass(29 * MINUTE, settle);
    expect(await lock.checkPin('4071')).toEqual({ waitSeconds: 40 });
    await world.clock.pass(40 * SECOND, settle);
    expect(await lock.checkPin('4071')).toBe('right');
  });

  it('have a wait that only grows shorter, also when the phone has been on as long as before', async () => {
    const { world } = await withPin();
    world.clock.restart(5 * MINUTE);
    // The ninth of them comes when the phone has been on for 26 and a half minutes.
    await tryWrong(world, await startLock(world), 8);
    const app = await startLock(world);
    await app.lock.checkPin('9999');
    world.clock.restart(20 * SECOND);
    const { lock } = await startLock(world);
    for (let left = 1780; left > 0; left -= 60) {
      expect(await lock.look()).toMatchObject({ waitSeconds: left });
      await world.clock.pass(MINUTE, settle);
    }
    expect(await lock.look()).toMatchObject({ waitSeconds: 0 });
  });

  it('stay counted when the app is ended', async () => {
    const { world, app } = await withPin();
    expect(await tryWrong(world, app, 4)).toHaveLength(4);
    for (const wait of [30, 60, 300, 900, 1800]) {
      const { lock } = await startLock(world);
      expect(await lock.checkPin('9999')).toEqual({ waitSeconds: wait });
      expect(await (await startLock(world)).lock.look()).toMatchObject({ waitSeconds: wait });
      await world.clock.pass(wait * SECOND, settle);
    }
    expect(await (await startLock(world)).lock.checkPin('9999')).toBe('otp_only');
    expect(await (await startLock(world)).lock.look()).toEqual({ by: 'code' });
  });

  it('are counted before they are compared, so that an end of the app gives none for nothing', async () => {
    const { world } = await withPin();
    const { phone } = world;
    for (let tries = 1; tries <= 3; tries += 1) {
      const { lock } = await startLock(world);
      // The app ends right after the phone has written, before anybody could see an answer.
      const { disk } = phone;
      const keys = disk.keyStore();
      const ended = await startLock(world, {
        get: keys.get,
        async set(name, value) {
          await keys.set(name, value);
          throw new Error('The app has ended.');
        },
      });
      await expect(ended.lock.checkPin('4071')).rejects.toThrow();
      expect(ended.lock.isOpen()).toBe(false);
      expect(held(world)).toMatchObject({ wrongTries: tries });
      expect(await lock.look()).toMatchObject({ by: 'pin' });
    }
  });

  it('are none where the phone cannot write them down: nothing is compared', async () => {
    const { world, app } = await withPin();
    world.phone.disk.fault = failing(/^key! pin\./, 13);
    for (const pin of ['9999', '4071']) {
      await expect(app.lock.checkPin(pin)).rejects.toThrow('storage full');
      expect(app.lock.isOpen()).toBe(false);
    }
    world.phone.disk.fault = () => undefined;
    expect(held(world)).toMatchObject({ wrongTries: 0 });
    expect(await app.lock.checkPin('4071')).toBe('right');
  });

  it('count each by itself when several come at once', async () => {
    const { world, app } = await withPin();
    const answers = await Promise.all(Array.from({ length: 7 }, () => app.lock.checkPin('9999')));
    expect(answers.slice(0, 4)).toEqual(['wrong', 'wrong', 'wrong', 'wrong']);
    expect(answers.slice(4)).toEqual([30, 30, 30].map((waitSeconds) => ({ waitSeconds })));
    expect(held(world)).toMatchObject({ wrongTries: 5 });
  });

  it('are those of each member alone', async () => {
    const { world, app } = await withPin();
    await tryWrong(world, app, 10);
    await signIn(world, app, BELA, 'bela');
    await app.lock.setPin('2222');
    expect(await app.lock.checkPin('2222')).toBe('right');
    expect(held(world)).toMatchObject({ wrongTries: 10 });
  });
});

describe('a sign-in with a code', () => {
  it('after ten wrong tries leads to a new PIN, and only that opens the places', async () => {
    const { world, app } = await withPin();
    await tryWrong(world, app, 10);
    await expect(app.lock.setPin('1111')).rejects.toThrow('comes first');
    await signIn(world, app);
    expect(app.lock.isOpen()).toBe(false);
    expect(await app.lock.look()).toEqual({ by: 'new_pin' });
    // Also when the app was ended in between.
    const { lock } = await startLock(world);
    expect(await lock.look()).toEqual({ by: 'new_pin' });
    (await lock.setPin('1111'))();
    expect(lock.isOpen()).toBe(true);
    expect(held(world)).toMatchObject({ wrongTries: 0, isForgotten: false });
    expect(await lock.checkPin('4071')).toBe('wrong');
  });

  it('leads to a new PIN where the member has said that the old one is forgotten', async () => {
    const { world, app } = await withPin();
    await tryWrong(world, app, 6);
    app.lock.forget();
    // Saying so changes nothing by itself.
    expect(held(world)).toMatchObject({ wrongTries: 6, isForgotten: false });
    expect(await app.lock.look()).toMatchObject({ by: 'pin' });
    await expect(app.lock.setPin('1111')).rejects.toThrow('comes first');
    await signIn(world, app);
    expect(await app.lock.look()).toEqual({ by: 'new_pin' });
    await app.lock.setPin('1111');
    expect(await app.lock.checkPin('1111')).toBe('right');
  });

  it('clears the count and the wait and keeps the PIN, where nobody has forgotten it', async () => {
    const { world, app } = await withPin();
    for (let at = 0; at < 5; at += 1) await app.lock.checkPin('9999');
    await signIn(world, app);
    expect(await app.lock.look()).toEqual({ by: 'pin', length: 4, waitSeconds: 0 });
    expect(held(world)).toMatchObject({ wrongTries: 0, isForgotten: false });
    expect(await app.lock.checkPin('4071')).toBe('right');
  });

  it('later on asks for no new PIN when the member has remembered the old one', async () => {
    const { world, app } = await withPin();
    app.lock.forget();
    expect(await app.lock.checkPin('4071')).toBe('right');
    await signIn(world, app);
    expect(await app.lock.look()).toMatchObject({ by: 'pin' });
  });

  it('of somebody else changes nothing of the PIN that was forgotten', async () => {
    const { world, app } = await withPin();
    await tryWrong(world, app, 6);
    const before = held(world);
    app.lock.forget();
    await signIn(world, app, BELA, 'bela');
    expect(held(world)).toEqual(before);
    await signIn(world, app);
    expect(await app.lock.look()).toEqual({ by: 'pin', length: 4, waitSeconds: 0 });
  });

  it('of somebody else leaves them the PIN of their own', async () => {
    const { world, app } = await withoutPin();
    await signIn(world, app, BELA, 'bela');
    await app.lock.setPin('2580');
    await signIn(world, app);
    app.lock.forget();
    await signIn(world, app, BELA, 'bela');
    expect(await app.lock.checkPin('2580')).toBe('right');
  });

  it('is not held up by a lock that cannot be written', async () => {
    const { world, app } = await withPin();
    world.phone.disk.fault = failing(/^key[?!] pin\./, 10);
    await signIn(world, app);
    expect(app.auth.state().memberId).toBe('anna');
    await expect(app.lock.look()).rejects.toThrow();
  });
});

it('no sign-in waits for ever for a phone that does not say how long it has been on', async () => {
  const { world, app } = await withPin();
  jest.useFakeTimers({ doNotFake: ['setImmediate', 'performance'] });
  world.clock.sinceBoot = () => new Promise(() => undefined);
  void app.lock.checkPin('4071');
  let isSignedIn = false;
  void signIn(world, app, BELA, 'bela').then(() => (isSignedIn = true));
  for (let second = 0; second < 20 && !isSignedIn; second += 1) {
    jest.advanceTimersByTime(SECOND);
    await settle();
  }
  jest.useRealTimers();
  expect(isSignedIn).toBe(true);
  expect(app.auth.state().memberId).toBe('bela');
});

describe('the phone that does not answer', () => {
  it('is never taken for one without a PIN, and loses neither the PIN nor the count', async () => {
    const { world, app } = await withPin();
    await tryWrong(world, app, 3);
    const before = held(world);
    world.phone.disk.fault = failing(/^key\? pin\./, 10);
    await expect(app.lock.look()).rejects.toThrow();
    await expect(app.lock.checkPin('4071')).rejects.toThrow();
    await expect(app.lock.setPin('1111')).rejects.toThrow();
    world.phone.disk.fault = () => undefined;
    expect(held(world)).toEqual(before);
    expect(await app.lock.checkPin('4071')).toBe('right');
  });
});

describe("the phone's own lock", () => {
  async function withPhone() {
    const world = lockWorld(new Phone());
    const app = await startLock(world);
    await signIn(world, app);
    return { world, app };
  }

  it('opens the three places, and the app keeps nothing of it', async () => {
    const { world, app } = await withPhone();
    expect(await app.lock.look()).toEqual({ by: 'phone' });
    expect(app.lock.isOpen()).toBe(false);
    expect(await app.lock.askPhone(QUESTION)).toBe('right');
    expect(app.lock.isOpen()).toBe(true);
    expect(world.lockOfPhone.asked).toEqual(['Unlock']);
    expect(world.phone.keys.has('pin.anna')).toBe(false);
  });

  it('opens nothing when it was closed or failed, and that is no wrong try', async () => {
    const { world, app } = await withPin();
    const before = held(world);
    for (const answer of ['left', 'failed'] as const) {
      world.lockOfPhone.answer = () => Promise.resolve(answer);
      expect(await app.lock.askPhone(QUESTION)).toBe(answer);
    }
    world.lockOfPhone.answer = () => Promise.reject(new Error('no activity'));
    expect(await app.lock.askPhone(QUESTION)).toBe('failed');
    expect(app.lock.unlocks()).toBe(0);
    expect(held(world)).toEqual(before);
  });

  it('is asked once for two who ask at the same time', async () => {
    const { world, app } = await withPhone();
    const answers: ((answer: 'right' | 'left') => void)[] = [];
    world.lockOfPhone.answer = () => new Promise((answer) => answers.push(answer));
    const both = [app.lock.askPhone(QUESTION), app.lock.askPhone(QUESTION)];
    await settle();
    expect(answers).toHaveLength(1);
    answers[0]?.('right');
    expect(await Promise.all(both)).toEqual(['right', 'right']);
    expect(app.lock.unlocks()).toBe(1);
    // It has been answered, so the next one is another.
    void app.lock.askPhone(QUESTION);
    expect(answers).toHaveLength(2);
  });

  it('is asked anew when a question was lost and its answer never comes', async () => {
    const { world, app } = await withPhone();
    world.lockOfPhone.answer = () => new Promise(() => undefined);
    void app.lock.askPhone(QUESTION);
    await world.clock.pass(3 * SECOND, settle);
    world.lockOfPhone.answer = () => Promise.resolve('right');
    expect(await app.lock.askPhone(QUESTION)).toBe('right');
    expect(app.lock.isOpen()).toBe(true);
  });

  it('says nothing of a member who signed in while the question stood', async () => {
    const { world, app } = await withPhone();
    let answer: (answer: 'right') => void = () => undefined;
    world.lockOfPhone.answer = () => new Promise((given) => (answer = given));
    const asked = app.lock.askPhone(QUESTION);
    await signIn(world, app, BELA, 'bela');
    answer('right');
    await asked;
    expect(app.lock.isOpen()).toBe(false);
    expect(app.lock.unlocks()).toBe(0);
    await signIn(world, app);
    expect(app.lock.isOpen()).toBe(false);
  });
});

describe('the three places', () => {
  /** Open since now, and followed. */
  async function opened() {
    const world = lockWorld(new Phone());
    const app = await startLock(world);
    await signIn(world, app);
    const seen: boolean[] = [];
    app.lock.subscribe(() => seen.push(app.lock.isOpen()));
    await app.lock.askPhone(QUESTION);
    return { world, app, seen };
  }

  it('are open 899 seconds after an unlock and closed at 900, and whoever follows them hears it', async () => {
    const { world, app, seen } = await opened();
    await world.clock.pass(899 * SECOND, settle);
    expect(app.lock.isOpen()).toBe(true);
    expect(seen).toEqual([true]);
    await world.clock.pass(SECOND, settle);
    expect(app.lock.isOpen()).toBe(false);
    expect(seen).toEqual([true, false]);
  });

  it('close as soon as one of the two clocks says that the time is over', async () => {
    const forward = await opened();
    forward.world.clock.set(forward.world.clock.now().getTime() + OPEN_MS);
    expect(forward.app.lock.isOpen()).toBe(false);

    const back = await opened();
    await back.world.clock.pass(10 * MINUTE, settle);
    // Set back by ten minutes, the clock would give the places ten minutes more.
    back.world.clock.set(back.world.clock.now().getTime() - 10 * MINUTE);
    expect(back.app.lock.isOpen()).toBe(true);
    await back.world.clock.pass(5 * MINUTE, settle);
    expect(back.app.lock.isOpen()).toBe(false);

    const before = await opened();
    before.world.clock.set(before.world.clock.now().getTime() - SECOND);
    expect(before.app.lock.isOpen()).toBe(false);
  });

  it('open 10 times in 10 by the PIN and by the phone, with no request to anybody', async () => {
    const { world, app } = await withPin();
    for (const hasLock of [false, true]) {
      world.lockOfPhone.hasLock = hasLock;
      for (let time = 1; time <= 10; time += 1) {
        expect(app.lock.isOpen()).toBe(false);
        const how = hasLock ? app.lock.askPhone(QUESTION) : app.lock.checkPin('4071');
        expect(await how).toBe('right');
        expect(app.lock.isOpen()).toBe(true);
        await world.clock.pass(15 * MINUTE, settle);
      }
    }
    // The sign-in alone has asked the server.
    expect(world.phone.sent).toHaveLength(2);
  });

  it('have their time from the newest unlock', async () => {
    const { world, app, seen } = await opened();
    await world.clock.pass(14 * MINUTE, settle);
    await app.lock.askPhone(QUESTION);
    await world.clock.pass(14 * MINUTE, settle);
    expect(app.lock.isOpen()).toBe(true);
    await world.clock.pass(MINUTE, settle);
    expect(seen).toEqual([true, true, false]);
  });

  it('are found closed by who comes back to an app whose timers have slept', async () => {
    const { world, app, seen } = await opened();
    world.front.become(false);
    world.clock.forget();
    await world.clock.pass(20 * MINUTE, settle);
    expect(seen).toEqual([true]);
    world.front.become(true);
    expect(seen).toEqual([true, false]);
    expect(app.lock.isOpen()).toBe(false);
  });

  it('are closed for whoever signs in next, and for the first one who comes back', async () => {
    const { world, app, seen } = await opened();
    await signIn(world, app, BELA, 'bela');
    expect(app.lock.isOpen()).toBe(false);
    expect(seen.at(-1)).toBe(false);
    await signIn(world, app);
    expect(app.lock.isOpen()).toBe(false);
  });

  it('are closed for them at once, also for a page that hears of the sign-in before the lock', async () => {
    const { world, app } = await opened();
    app.stop();
    const seen: unknown[] = [];
    app.auth.subscribe(() => seen.push([app.auth.state().memberId, app.lock.isOpen()]));
    app.lock.start();
    await app.lock.askPhone(QUESTION);
    await signIn(world, app, BELA, 'bela');
    expect(seen).toContainEqual(['bela', false]);
    expect(seen).not.toContainEqual(['bela', true]);
  });

  it('stay open over a sign-in of the same member, and closed over a new start', async () => {
    const { world, app } = await opened();
    await signIn(world, app);
    expect(app.lock.isOpen()).toBe(true);
    expect((await startLock(world)).lock.isOpen()).toBe(false);
  });

  it('close sooner in a test build, and never later than for everybody', async () => {
    const { world, app } = await opened();
    app.lock.closeAfter(5 * SECOND);
    expect(app.lock.isOpen()).toBe(false);
    await app.lock.askPhone(QUESTION);
    await world.clock.pass(5 * SECOND, settle);
    expect(app.lock.isOpen()).toBe(false);
    app.lock.closeAfter(DAY);
    await app.lock.askPhone(QUESTION);
    await world.clock.pass(OPEN_MS, settle);
    expect(app.lock.isOpen()).toBe(false);
  });

  it('close, and ring no more, when the lock is stopped', async () => {
    const { world, app, seen } = await opened();
    app.stop();
    expect(app.lock.isOpen()).toBe(false);
    const heard = seen.length;
    await world.clock.pass(OPEN_MS, settle);
    world.front.become(true);
    expect(seen).toHaveLength(heard);
  });
});

describe('an app that is installed again', () => {
  // After ten wrong tries a new PIN is asked for anyway, so the other two say more.
  it.each([0, 6, 10])(
    'knows nothing of a PIN that was kept, nor of its %i tries',
    async (tries) => {
      const { world, app } = await withPin();
      await tryWrong(world, app, tries);
      const stale = held(world);
      world.phone.disk.reinstall();
      const { auth, lock } = await startLock(world);
      // Nobody is signed in, so a code is asked for first (S05).
      expect(auth.state().memberId).toBeNull();
      expect(held(world)).toEqual(stale);
      await signIn(world, { ...app, auth, lock });
      expect(await lock.look()).toEqual({ by: 'new_pin' });
      await lock.setPin('1111');
      expect(held(world)).toMatchObject({ wrongTries: 0 });
      expect(await lock.checkPin('4071')).toBe('wrong');
    },
  );
});

it('nothing can be asked of a phone on which nobody is signed in', async () => {
  const world = lockWorld(new Phone());
  world.lockOfPhone.hasLock = false;
  const { lock } = await startLock(world);
  expect(lock.isOpen()).toBe(false);
  await expect(lock.look()).rejects.toThrow('Nobody is signed in');
  await expect(lock.setPin('4071')).rejects.toThrow('Nobody is signed in');
});
