/** @jest-environment node */
import { ANNA, BELA, Phone, renewed, sentCode, signedIn } from '@/dev/phone';
import { NoAnswer } from '@/network/errors';
import { openEntries } from '@/services/auth/entries';
import { TestClock } from '@/services/sync/testing';
import { nodeRandom, nodeSha256 } from '@/storage/node';
import { failing } from '@/storage/node/phone';

import { createStepUp, NotUnlocked, SignInFirst } from './step-up';
import { FakeConfirming } from './testing';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const settle = () => new Promise<void>((done) => setImmediate(done));
const PROBE = '/v1/step-up/probe';

/** The app's sign-in, its client and its step-up on one phone, and a server that checks proofs. */
function begin() {
  const phone = new Phone();
  const clock = new TestClock();
  const server = new FakeConfirming(clock);
  phone.confirming = server;
  let sessions = 0;

  async function open() {
    const auth = await phone.open();
    let unlocks = 0;
    const contacts = new Set<() => void>();
    const stepUp = createStepUp({
      ...{ server: phone.server, keys: phone.disk.keyStore(), auth, clock },
      lock: { unlocks: () => unlocks },
      ...{ random: nodeRandom, sha256: nodeSha256 },
      onContact(act) {
        contacts.add(act);
        return () => contacts.delete(act);
      },
    });
    const stop = stepUp.start();
    return {
      ...{ auth, stepUp, stop },
      /** The member has just unlocked the phone. */
      unlock: () => void (unlocks += 1),
      /** The server was reached for something else. */
      async contact() {
        contacts.forEach((act) => act());
        await quiet();
      },
    };
  }
  type App = Awaited<ReturnType<typeof open>>;

  /** With a code. Each time the session has other tokens. */
  async function signIn({ auth }: App, member = 'anna') {
    const token = `cca_${member}_${(sessions += 1)}`;
    server.signIn(member, token);
    phone.replies = [sentCode, signedIn(member, { access_token: token })];
    await auth.requestCode(member === 'anna' ? ANNA : BELA);
    await auth.verifyCode('123456');
    await quiet();
  }
  /** What the phone keeps for it. */
  const held = (app: App, member = 'anna') =>
    openEntries(phone.disk.keyStore(), app.auth.installId()).readOf('step-up', member);
  return { phone, clock, server, open, signIn, held };
}
const quiet = async () => {
  for (let turns = 0; turns < 30; turns += 1) await settle();
};

/** Anna has signed in, and the server holds the secret of her phone. */
async function ready() {
  const world = begin();
  const app = await world.open();
  await world.signIn(app);
  return { ...world, app };
}
type Ready = Awaited<ReturnType<typeof ready>>;

/** The button is pressed, the phone unlocked where that is asked for, and the request sent. */
async function press({ app }: Pick<Ready, 'app'>, body: unknown = { kind: 'synthetic' }) {
  const confirmation = await app.stepUp.begin('post', PROBE, { body });
  if (confirmation.needsUnlock) app.unlock();
  return confirmation.send();
}
const cutTheLine = () => {
  throw new TypeError('Network request failed');
};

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
    await expect(app.stepUp.begin('post', PROBE, { body: {} })).rejects.toThrow(SignInFirst);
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
    await expect(app.stepUp.begin('post', PROBE, { body: {} })).rejects.toThrow(SignInFirst);
    expect(world.server.requests).toHaveLength(0);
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
    await expect(press(world, body)).resolves.toEqual({ ok: true });
    expect(world.server.done).toEqual([JSON.stringify(body)]);
  });

  it('is not sent before the member has unlocked the phone for it', async () => {
    const world = await ready();
    const { app, server, clock } = world;
    // An unlock that was there before the button was pressed is none for this action.
    app.unlock();
    const confirmation = await app.stepUp.begin('post', PROBE, { body: {} });
    expect(confirmation.needsUnlock).toBe(true);
    await expect(confirmation.send()).rejects.toThrow(NotUnlocked);
    expect(server.requests).toHaveLength(1);
    app.unlock();
    await expect(confirmation.send()).resolves.toEqual({ ok: true });

    // The next action needs an unlock of its own, however soon it comes.
    const next = await app.stepUp.begin('post', PROBE, { body: {} });
    expect(next.needsUnlock).toBe(true);
    await expect(next.send()).rejects.toThrow(NotUnlocked);
    await clock.pass(MINUTE, settle);
    expect(server.done).toHaveLength(1);
  });

  it('asks for no second unlock within two minutes when no answer came', async () => {
    const world = await ready();
    const { app, server, clock } = world;
    server.arriving = cutTheLine;
    await expect(press(world)).rejects.toThrow(NoAnswer);
    await clock.pass(119 * SECOND, settle);
    const soon = await app.stepUp.begin('post', PROBE, { body: { kind: 'synthetic' } });
    expect(soon.needsUnlock).toBe(false);
    await clock.pass(SECOND, settle);
    const late = await app.stepUp.begin('post', PROBE, { body: { kind: 'synthetic' } });
    expect(late.needsUnlock).toBe(true);
    // One that says something else is another action.
    const other = await app.stepUp.begin('post', PROBE, { body: { kind: 'another' } });
    expect(other.needsUnlock).toBe(true);
  });

  it('is done once when its answer was lost, and the member hears the first one', async () => {
    const world = await ready();
    const { server, clock } = world;
    server.leaving = ({ route }) => {
      if (route.endsWith('probe')) cutTheLine();
    };
    await expect(press(world)).rejects.toThrow(NoAnswer);
    server.leaving = () => undefined;
    await clock.pass(30 * MINUTE, settle);
    await expect(press(world)).resolves.toEqual({ ok: true });
    expect(server.done).toHaveLength(1);
    const [one, other] = server.to('probe').map(({ headers }) => [...headers]);
    expect(other).toEqual(one);
    // It is done, so the same once more is another action, with a key of its own.
    await expect(press(world)).resolves.toEqual({ ok: true });
    expect(server.done).toHaveLength(2);
    expect(server.to('challenge')).toHaveLength(2);
  });

  it('is sent again as it was when it never came, and with a new proof when that is too old', async () => {
    const world = await ready();
    const { server, clock } = world;
    server.arriving = ({ route }) => {
      if (route.endsWith('probe')) cutTheLine();
    };
    await expect(press(world)).rejects.toThrow(NoAnswer);
    server.arriving = () => undefined;
    await clock.pass(5 * MINUTE, settle);
    await expect(press(world)).resolves.toEqual({ ok: true });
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
    server.leaving = ({ route }) => {
      if (route.endsWith('challenge')) cutTheLine();
    };
    await expect(press(world)).rejects.toThrow(NoAnswer);
    expect(server.to('probe')).toHaveLength(0);
    server.leaving = () => undefined;
    await expect(press(world)).resolves.toEqual({ ok: true });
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
    // Each challenge has grown too old before its answer comes.
    let isSlow = true;
    server.arriving = ({ route }) => {
      if (isSlow && route.endsWith('probe')) void clock.pass(121 * SECOND, settle);
    };
    const refusal = await press(world).catch((error: unknown) => error);
    expect(refusal).toMatchObject({ code: 'step_up_expired' });
    // Two minutes after the unlock there is no second try by itself.
    expect(server.to('probe')).toHaveLength(1);
    isSlow = false;
    const next = await app.stepUp.begin('post', PROBE, { body: { kind: 'synthetic' } });
    expect(next.needsUnlock).toBe(true);
    app.unlock();
    await expect(next.send()).resolves.toEqual({ ok: true });
    const keys = server.to('probe').map(({ headers }) => headers.get('Idempotency-Key'));
    expect(new Set(keys).size).toBe(1);
    expect(server.done).toHaveLength(1);
  });

  it('is another action after a refusal of its own', async () => {
    const world = await ready();
    const { server } = world;
    const no = { error: { code: 'not_found', message: { kn: 'ಇಲ್ಲ.', en: 'No.' } } };
    server.refusal = [404, no];
    await expect(press(world)).rejects.toMatchObject({ code: 'not_found' });
    server.refusal = null;
    await expect(press(world)).resolves.toEqual({ ok: true });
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

  it('registers first what still waits, when there is time for it', async () => {
    const world = begin();
    const app = await world.open();
    world.server.arriving = cutTheLine;
    await world.signIn(app);
    await expect(app.stepUp.begin('post', PROBE, { body: {} })).rejects.toThrow(NoAnswer);
    world.server.arriving = () => undefined;
    await world.clock.pass(9 * MINUTE, settle);
    await expect(press({ app })).resolves.toEqual({ ok: true });
  });

  it('says that too many were asked for, and for how long', async () => {
    const world = await ready();
    for (let at = 0; at < 20; at += 1) await press(world, { at });
    await expect(press(world, { at: 21 })).rejects.toMatchObject({
      code: 'too_many_challenges',
      retryAfterSeconds: 600,
    });
  });

  it('is asked of nobody where nobody is signed in', async () => {
    const world = begin();
    const app = await world.open();
    await expect(app.stepUp.begin('post', PROBE, { body: {} })).rejects.toThrow(SignInFirst);
  });
});

it('no error and no other request holds the secret, the nonce or the proof', async () => {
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
  const said = errors.map((error) => `${String(error)} ${JSON.stringify(error)}`).join('\n');
  for (const hidden of [secret, ...nonces, ...proofs]) {
    expect(hidden).toHaveLength(44);
    expect(said).not.toContain(hidden);
    expect(server.requests.filter(({ body }) => body.includes(hidden)).length).toBe(
      hidden === secret ? 1 : 0,
    );
  }
});
