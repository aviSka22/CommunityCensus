/** @jest-environment node */
import { ANNA, refusal, renewed, sentCode } from '@/dev/phone';
import { NoAnswer } from '@/network/errors';
import { failing } from '@/storage/node/phone';

import { NotUnlocked, SignInFirst } from './step-up';
import {
  actionOf,
  aPhoneThatConfirms as begin,
  cutTheLine,
  press,
  quiet,
  readyToConfirm as ready,
  settle,
} from './testing';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
afterEach(() => jest.restoreAllMocks());

describe('the secret of this phone', () => {
  it('is written down before it is sent, and is then no more to be sent', async () => {
    const world = begin();
    const app = await world.open();
    const waiting: unknown[] = [];
    world.server.arriving = ({ route }) => {
      if (route.startsWith('PUT')) waiting.push(world.phone.keys.get('step-up.anna'));
    };
    await world.signIn(app);
    const secret = world.server.secrets.get('anna') ?? '';
    expect(Buffer.from(secret, 'base64')).toHaveLength(32);
    expect(waiting).toEqual([expect.stringContaining('"waiting"')]);
    expect(waiting).toEqual([expect.stringContaining(secret)]);
    expect(await world.held(app)).toMatchObject({ secret, standing: 'registered' });
    await app.contact();
    expect(world.server.requests).toHaveLength(1);
  });

  it('is another one after each sign-in with a code, and that of each member is their own', async () => {
    const { server, signIn, app, held } = await ready();
    const first = server.secrets.get('anna');
    await signIn(app);
    const second = server.secrets.get('anna');
    expect(second).not.toBe(first);
    await signIn(app, 'bela');
    expect(server.secrets.get('bela')).not.toBe(second);
    expect(await held(app)).toMatchObject({ secret: second, standing: 'registered' });
    expect(server.to('secret')).toHaveLength(3);
  });

  it('goes again as it was, with its key, after the app was ended before the answer', async () => {
    const world = begin();
    const app = await world.open();
    world.server.arriving = cutTheLine;
    await world.signIn(app);
    expect(await world.held(app)).toMatchObject({ standing: 'waiting' });
    app.stop();
    world.server.arriving = () => undefined;
    const again = await world.open();
    // Nothing is asked for before the server was reached for something else.
    await quiet();
    expect(world.server.requests).toHaveLength(1);
    await again.contact();
    const [one, other] = world.server.requests;
    expect(other?.body).toBe(one?.body);
    expect(other?.headers.get('Idempotency-Key')).toBe(one?.headers.get('Idempotency-Key'));
    expect(await world.held(again)).toMatchObject({ standing: 'registered' });
  });

  it('counts as registered also where only the answer was lost', async () => {
    const world = begin();
    const app = await world.open();
    world.server.leaving = cutTheLine;
    await world.signIn(app);
    world.server.leaving = () => undefined;
    // Later than the server takes a new one: it knows the key, and says what it has said.
    await world.clock.pass(11 * MINUTE, settle);
    await app.contact();
    expect(await world.held(app)).toMatchObject({ standing: 'registered' });
    await expect(press({ app })).resolves.toEqual({ ok: true });
  });

  it('is sent no more once the ten minutes are over: the next action asks for a code', async () => {
    const world = begin();
    const app = await world.open();
    world.server.arriving = cutTheLine;
    await world.signIn(app);
    world.server.arriving = () => undefined;
    await world.clock.pass(11 * MINUTE, settle);
    await app.contact();
    expect(await world.held(app)).toMatchObject({ standing: 'useless' });
    const asked = world.server.requests.length;
    await app.contact();
    await expect(actionOf({ app }).needsUnlock()).rejects.toThrow(SignInFirst);
    expect(world.server.requests).toHaveLength(asked);
    await world.signIn(app);
    await expect(press({ app })).resolves.toEqual({ ok: true });
  });

  it('of a second sign-in is not undone by the answer to the first', async () => {
    const world = begin();
    const app = await world.open();
    let answer = (): void => undefined;
    const { fetch } = world.server;
    let isHeld = true;
    world.phone.confirming = {
      async fetch(url, init) {
        const response = await fetch(url, init);
        if (isHeld) await new Promise<void>((given) => (answer = given));
        return response;
      },
    };
    await world.signIn(app);
    isHeld = false;
    await world.signIn(app);
    const newest = await world.held(app);
    expect(newest?.standing).toBe('waiting');
    answer();
    await quiet();
    expect(await world.held(app)).toEqual({ ...newest, standing: 'registered' });
    expect(world.server.secrets.get('anna')).toBe(newest?.secret);
  });

  it('never keeps anybody from signing in, also where the phone cannot keep it', async () => {
    const world = begin();
    const app = await world.open();
    world.phone.disk.fault = failing(/^key[!?] step-up\./, 13);
    await world.signIn(app);
    expect(app.auth.state().memberId).toBe('anna');
    world.phone.disk.fault = () => undefined;
    await expect(actionOf({ app }).needsUnlock()).rejects.toThrow(SignInFirst);
    expect(world.server.requests).toHaveLength(0);
  });

  it('goes with the new session, also when the app tells of something else before that', async () => {
    const world = await ready();
    const { app, server, clock, phone, held } = world;
    await clock.pass(11 * MINUTE, settle);
    // Somebody else holds the sign-in up for a while, and a new code is asked for meanwhile.
    let goOn = (): void => undefined;
    app.auth.onSignedIn(() => new Promise<void>((done) => (goOn = done)));
    const signingIn = world.signIn(app);
    await quiet();
    phone.replies = [sentCode];
    await app.auth.requestCode(ANNA);
    await quiet();
    goOn();
    await signingIn;
    expect(server.to('secret').map(({ headers }) => headers.get('Authorization'))).toEqual([
      ...['Bearer cca_anna_1', 'Bearer cca_anna_2'],
    ]);
    expect(await held(app)).toMatchObject({ standing: 'registered' });
  });

  it('is looked for at no contact any more once the server has it', async () => {
    const { app, phone } = await ready();
    const steps: string[] = [];
    phone.disk.fault = (step) => void steps.push(step);
    for (let times = 0; times < 3; times += 1) await app.contact();
    expect(steps.filter((step) => step.includes('step-up'))).toEqual([]);
  });

  it('of an earlier installation is not taken where the phone cannot keep a new one', async () => {
    const { server, phone, open, signIn, app } = await ready();
    app.stop();
    phone.disk.reinstall();
    const again = await open();
    phone.disk.fault = failing(/^key! step-up\./, 13);
    await signIn(again);
    const before = server.requests.length;
    await expect(actionOf({ app: again }).needsUnlock()).rejects.toThrow(SignInFirst);
    expect(server.requests).toHaveLength(before);
  });

  it('of an app that was removed does not count when it is installed again', async () => {
    const { server, phone, open, signIn, app } = await ready();
    const stale = server.secrets.get('anna');
    app.stop();
    phone.disk.reinstall();
    const again = await open();
    // Nobody is signed in there, and the key store still holds the old one.
    expect(again.auth.state().memberId).toBeNull();
    expect(phone.keys.get('step-up.anna')).toContain(stale);
    await again.contact();
    expect(server.requests).toHaveLength(1);
    await signIn(again);
    expect(server.secrets.get('anna')).not.toBe(stale);
    expect(phone.keys.get('step-up.anna')).not.toContain(stale);
  });
});

describe('a risky action', () => {
  it('goes with a proof that the server finds good, over the text as it is sent', async () => {
    const world = await ready();
    const body = { who: 'ಸಂಚಾಲಕರು', count: 3, note: 'a "quote" and a\nline' };
    await expect(press(world, actionOf(world, body))).resolves.toEqual({ ok: true });
    expect(world.server.done).toEqual([JSON.stringify(body)]);
  });

  it('is not sent before the member has unlocked the phone for it', async () => {
    const world = await ready();
    const { app, server, clock } = world;
    // An unlock that was there before the button was pressed is none for this action.
    app.unlock();
    const action = actionOf(world);
    expect(await action.needsUnlock()).toBe(true);
    await expect(action.send()).rejects.toThrow(NotUnlocked);
    expect(server.requests).toHaveLength(1);
    app.unlock();
    await expect(action.send()).resolves.toEqual({ ok: true });

    // The next one needs an unlock of its own, however soon it comes, also from the same button.
    for (const next of [action, actionOf(world)]) {
      expect(await next.needsUnlock()).toBe(true);
      await expect(next.send()).rejects.toThrow(NotUnlocked);
    }
    await clock.pass(MINUTE, settle);
    expect(server.done).toHaveLength(1);
  });

  it('asks for no second unlock within two minutes when no answer came', async () => {
    const world = await ready();
    const { server, clock } = world;
    const action = actionOf(world);
    server.arriving = cutTheLine;
    await expect(press(world, action)).rejects.toThrow(NoAnswer);
    await clock.pass(119 * SECOND, settle);
    expect(await action.needsUnlock()).toBe(false);
    // It was made for this action, and for no other.
    expect(await actionOf(world).needsUnlock()).toBe(true);
    await clock.pass(SECOND, settle);
    expect(await action.needsUnlock()).toBe(true);
  });

  it('is done once when its answer was lost, and the member hears the first one', async () => {
    const world = await ready();
    const { server, clock } = world;
    const action = actionOf(world);
    server.leaving = ({ route }) => {
      if (route.endsWith('probe')) cutTheLine();
    };
    await expect(press(world, action)).rejects.toThrow(NoAnswer);
    server.leaving = () => undefined;
    await clock.pass(30 * MINUTE, settle);
    await expect(press(world, action)).resolves.toEqual({ ok: true });
    expect(server.done).toHaveLength(1);
    const [one, other] = server.to('probe').map(({ headers }) => [...headers]);
    expect(other).toEqual(one);
    // It is done, so the same once more is another action, with a key of its own.
    await expect(press(world, action)).resolves.toEqual({ ok: true });
    expect(server.done).toHaveLength(2);
    expect(server.to('challenge')).toHaveLength(2);
  });

  it('is never taken for one that was given up without an answer, though it says the same', async () => {
    const world = await ready();
    const { server } = world;
    server.leaving = ({ route }) => {
      if (route.endsWith('probe')) cutTheLine();
    };
    await expect(press(world)).rejects.toThrow(NoAnswer);
    server.leaving = () => undefined;
    // Later the member wishes for the same again, and it has to be done again.
    await expect(press(world)).resolves.toEqual({ ok: true });
    expect(server.done).toHaveLength(2);
  });

  it('is sent again as it was when it never came, and with a new proof when that is too old', async () => {
    const world = await ready();
    const { server, clock } = world;
    const action = actionOf(world);
    server.arriving = ({ route }) => {
      if (route.endsWith('probe')) cutTheLine();
    };
    await expect(press(world, action)).rejects.toThrow(NoAnswer);
    server.arriving = () => undefined;
    await clock.pass(5 * MINUTE, settle);
    await expect(press(world, action)).resolves.toEqual({ ok: true });
    const tries = server.to('probe').map(({ headers }) => ({
      key: headers.get('Idempotency-Key'),
      challenge: headers.get('X-Step-Up-Challenge'),
    }));
    // The old one, which was too late, and a new one by itself, because the unlock was just now.
    expect(tries).toHaveLength(3);
    expect(tries[1]).toEqual(tries[0]);
    expect(tries[2]?.challenge).not.toBe(tries[0]?.challenge);
    expect(tries[2]?.key).toBe(tries[0]?.key);
    expect(server.done).toHaveLength(1);
  });

  it('gets the same challenge again when only that was lost', async () => {
    const world = await ready();
    const { server } = world;
    const action = actionOf(world);
    server.leaving = ({ route }) => {
      if (route.endsWith('challenge')) cutTheLine();
    };
    await expect(press(world, action)).rejects.toThrow(NoAnswer);
    expect(server.to('probe')).toHaveLength(0);
    server.leaving = () => undefined;
    await expect(press(world, action)).resolves.toEqual({ ok: true });
    const keys = server.to('challenge').map(({ headers }) => headers.get('Idempotency-Key'));
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
    // And another one for the next action.
    await press(world);
    expect(server.to('challenge')[2]?.headers.get('Idempotency-Key')).not.toBe(keys[0]);
  });

  it('is tried once more by itself when the server was too slow, and not for ever', async () => {
    const world = await ready();
    const { app, server, clock } = world;
    const action = actionOf(world);
    // Each challenge has grown too old before its answer comes.
    let isSlow = true;
    server.arriving = ({ route }) => {
      if (isSlow && route.endsWith('probe')) void clock.pass(121 * SECOND, settle);
    };
    const refusal = await press(world, action).catch((error: unknown) => error);
    expect(refusal).toMatchObject({ code: 'step_up_expired' });
    // Two minutes after the unlock there is no second try by itself.
    expect(server.to('probe')).toHaveLength(1);
    isSlow = false;
    expect(await action.needsUnlock()).toBe(true);
    app.unlock();
    await expect(action.send()).resolves.toEqual({ ok: true });
    const keys = server.to('probe').map(({ headers }) => headers.get('Idempotency-Key'));
    expect(new Set(keys).size).toBe(1);
    expect(server.done).toHaveLength(1);
  });

  it.each([
    [500, 'internal'],
    [403, 'frozen'],
    [403, 'member_switched_off'],
    [403, 'phone_replaced'],
    [403, 'phone_lost'],
  ])(
    'is still the same one after an answer that says nothing of it: %i %s',
    async (status, code) => {
      const world = await ready();
      const { server } = world;
      const action = actionOf(world);
      const said = { error: { code, message: { kn: 'ಇಲ್ಲ.', en: 'No.' } } };
      server.instead = ({ route }) => (route.endsWith('probe') ? [status, said] : null);
      await expect(press(world, action)).rejects.toMatchObject({ code });
      server.instead = () => null;
      await expect(press(world, action)).resolves.toEqual({ ok: true });
      expect(server.done).toHaveLength(1);
      expect(server.to('challenge')).toHaveLength(1);
    },
  );

  it('is still the same one when the session was over and the member has signed in again', async () => {
    const world = await ready();
    const { app, server, phone, signIn } = world;
    const action = actionOf(world);
    server.leaving = ({ route }) => {
      if (route.endsWith('probe')) cutTheLine();
    };
    await expect(press(world, action)).rejects.toThrow(NoAnswer);
    server.leaving = () => undefined;
    server.sessions.clear();
    phone.replies = [refusal(401, 'session_expired')];
    await expect(press(world, action)).rejects.toMatchObject({ status: 401 });
    // The secret is another one since. The first answer is given all the same.
    await signIn(app);
    await expect(press(world, action)).resolves.toEqual({ ok: true });
    expect(server.done).toHaveLength(1);
  });

  it('is another action after a refusal of its own', async () => {
    const world = await ready();
    const { server } = world;
    const no = { error: { code: 'not_found', message: { kn: 'ಇಲ್ಲ.', en: 'No.' } } };
    server.refusal = [404, no];
    const action = actionOf(world);
    await expect(press(world, action)).rejects.toMatchObject({ code: 'not_found' });
    server.refusal = null;
    await expect(press(world, action)).resolves.toEqual({ ok: true });
    const [one, other] = server.to('probe').map(({ headers }) => headers.get('Idempotency-Key'));
    expect(other).not.toBe(one);
    expect(server.done).toHaveLength(1);
  });

  it('goes again with the same proof after the token was renewed', async () => {
    const world = await ready();
    const { server, phone } = world;
    server.arriving = ({ route, headers }) => {
      const isOld = headers.get('Authorization') === 'Bearer cca_anna_1';
      if (route.endsWith('probe') && isOld) server.sessions.delete('cca_anna_1');
    };
    server.sessions.set('cca_new_7', 'anna');
    phone.replies = [renewed(7)];
    await expect(press(world)).resolves.toEqual({ ok: true });
    const [one, other] = server.to('probe').map(({ headers }) => headers.get('X-Step-Up-Proof'));
    expect(other).toBe(one);
    expect(server.to('challenge')).toHaveLength(1);
  });

  it('leads to a sign-in when the server holds another secret', async () => {
    const world = await ready();
    const { app, server, signIn, held } = world;
    server.secrets.set('anna', Buffer.alloc(32, 7).toString('base64'));
    await expect(press(world)).rejects.toThrow(SignInFirst);
    // Twice, each time with a new challenge, and then no more.
    expect(server.to('probe')).toHaveLength(2);
    expect(server.to('challenge')).toHaveLength(2);
    expect(await held(app)).toMatchObject({ standing: 'useless' });
    await expect(press(world)).rejects.toThrow(SignInFirst);
    expect(server.requests).toHaveLength(5);
    await signIn(app);
    await expect(press(world)).resolves.toEqual({ ok: true });
  });

  it('leads to a sign-in when the server knows of no secret', async () => {
    const world = await ready();
    world.server.secrets.clear();
    await expect(press(world)).rejects.toThrow(SignInFirst);
    expect(world.server.to('probe')).toHaveLength(0);
    await expect(press(world)).rejects.toThrow(SignInFirst);
    expect(world.server.to('challenge')).toHaveLength(1);
  });

  it('leaves the secret of a sign-in alone that came while the request was on its way', async () => {
    const world = await ready();
    const { app, server, signIn, held } = world;
    // The session ended meanwhile, and the server gives it no challenge any more.
    const said = { error: { code: 'step_up_not_registered', message: { kn: 'ಇಲ್ಲ.', en: 'No.' } } };
    let goOn = (): void => undefined;
    const { fetch } = server;
    world.phone.confirming = {
      async fetch(url, init) {
        if (!String(url).endsWith('challenge')) return fetch(url, init);
        await new Promise<void>((done) => (goOn = done));
        return new Response(JSON.stringify(said), { status: 409 });
      },
    };
    const pressed = press(world).catch((error: unknown) => error);
    await quiet();
    await signIn(app);
    goOn();
    expect(await pressed).toBeInstanceOf(SignInFirst);
    expect(await held(app)).toMatchObject({ standing: 'registered' });
  });

  it('registers first what still waits, when there is time for it', async () => {
    const world = begin();
    const app = await world.open();
    world.server.arriving = cutTheLine;
    await world.signIn(app);
    await expect(actionOf({ app }).needsUnlock()).rejects.toThrow(NoAnswer);
    world.server.arriving = () => undefined;
    await world.clock.pass(9 * MINUTE, settle);
    await expect(press({ app })).resolves.toEqual({ ok: true });
  });

  it('says that too many were asked for, and for how long', async () => {
    const world = await ready();
    for (let at = 0; at < 20; at += 1) await press(world);
    await expect(press(world)).rejects.toMatchObject({
      code: 'too_many_challenges',
      retryAfterSeconds: 600,
    });
  });

  it('is asked of nobody where nobody is signed in', async () => {
    const world = begin();
    const app = await world.open();
    await expect(actionOf({ app }).needsUnlock()).rejects.toThrow(SignInFirst);
  });
});

it('no error, no line of the log and no other request holds the secret, a nonce or a proof', async () => {
  const told: unknown[] = [];
  for (const how of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    jest.spyOn(console, how).mockImplementation((...line: unknown[]) => void told.push(...line));
  }
  const world = await ready();
  const { server, phone, app, held } = world;
  const errors: unknown[] = [];
  const nonces: string[] = [];
  const { fetch } = server;
  phone.confirming = {
    async fetch(url, init) {
      const response = await fetch(url, init);
      const text = await response.text();
      const { nonce } = JSON.parse(text) as { nonce?: string };
      if (nonce !== undefined) nonces.push(nonce);
      return new Response(text, { status: response.status });
    },
  };
  for (const trouble of [
    () => (server.arriving = cutTheLine),
    () =>
      (server.refusal = [422, { error: { code: 'bad_reason', message: { kn: 'x', en: 'x' } } }]),
    () => void world.clock.pass(121 * SECOND, settle),
    () => server.secrets.set('anna', Buffer.alloc(32, 9).toString('base64')),
  ]) {
    trouble();
    await press(world).catch((error: unknown) => errors.push(error));
    server.arriving = () => undefined;
    server.refusal = null;
  }
  const secret = (await held(app))?.secret ?? '';
  const proofs = server.to('probe').map(({ headers }) => headers.get('X-Step-Up-Proof') ?? '');
  expect([errors.length > 2, nonces.length > 2, proofs.length > 2]).toEqual([true, true, true]);
  const said = [...errors, ...told].map((one) => `${String(one)} ${JSON.stringify(one)}`);
  // A proof goes in its own header, the secret in the body of its registration, and no more.
  const sent = server.requests.map(({ route, headers, body }) => {
    const others = [...headers].filter(([name]) => name !== 'x-step-up-proof');
    return JSON.stringify([route, others, body]);
  });
  for (const hidden of [secret, ...nonces, ...proofs]) {
    expect(hidden).toHaveLength(44);
    expect(said.join('\n')).not.toContain(hidden);
    expect(sent.filter((one) => one.includes(hidden))).toHaveLength(hidden === secret ? 1 : 0);
  }
});
