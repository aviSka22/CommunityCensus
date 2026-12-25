import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';

import { ANNA, BELA, Phone, sentCode, signedIn } from '@/dev/phone';
import { openEntries } from '@/services/auth/entries';
import { TestClock } from '@/services/sync/testing';
import { nodeRandom, nodeSha256 } from '@/storage/node';

import { createStepUp } from './step-up';

/** The server's own times and limit (security.md, section 10). */
const CHALLENGE_MS = 2 * 60 * 1000;
const REGISTER_MS = 10 * 60 * 1000;
const PER_HOUR = 20;
const HOUR = 60 * 60 * 1000;

interface Challenge {
  readonly nonce: string;
  readonly memberId: string;
  readonly at: number;
  isUsed: boolean;
}
interface Asked {
  readonly route: string;
  readonly headers: Headers;
  readonly body: string;
}
type Said = readonly [status: number, body: object];
const refused = (status: number, code: string, more: object = {}): Said => [
  status,
  { error: { code, message: { kn: 'ಇಲ್ಲ.', en: 'No.' }, ...more } },
];

/**
 * The secret, the challenge and the probe of the server, as far as a phone can tell. It makes each
 * proof itself, with the crypto of Node, and keeps the first answer of each repeat key.
 */
export class FakeConfirming {
  /** Whose each access token is. */
  readonly sessions = new Map<string, string>();
  /** When each session began with a code, by its token and by `clock`. */
  readonly signedInAt = new Map<string, number>();
  readonly secrets = new Map<string, string>();
  readonly requests: Asked[] = [];
  /** The body of each risky request that was done, once for each time. */
  readonly done: string[] = [];
  /** What the action itself is refused with, once its proof was found good. */
  refusal: Said | null = null;
  /** Before anything is done, and after everything is. What one throws is a lost connection. */
  arriving: (asked: Asked) => void = () => undefined;
  leaving: (asked: Asked) => void = () => undefined;
  /** What is answered in place of the truth, after everything was done. */
  instead: (asked: Asked) => Said | null = () => null;
  readonly #clock: { elapsed(): number };
  readonly #challenges = new Map<string, Challenge>();
  readonly #first = new Map<string, { readonly what: string; readonly said: Said }>();

  constructor(clock: { elapsed(): number }) {
    this.#clock = clock;
  }

  signIn(memberId: string, token: string): void {
    this.sessions.set(token, memberId);
    this.signedInAt.set(token, this.#clock.elapsed());
  }

  /** The requests to one route, in their order. */
  to(route: string): Asked[] {
    return this.requests.filter((asked) => asked.route.endsWith(route));
  }

  readonly fetch = async (url: unknown, init?: RequestInit): Promise<Response> => {
    const asked = {
      route: `${init?.method} ${new URL(String(url)).pathname}`,
      headers: new Headers(init?.headers),
      body: String(init?.body ?? ''),
    };
    this.requests.push(asked);
    await Promise.resolve();
    this.arriving(asked);
    const truth = this.#answer(asked);
    this.leaving(asked);
    const [status, body] = this.instead(asked) ?? truth;
    return new Response(JSON.stringify(body), { status });
  };

  #answer(asked: Asked): Said {
    const token = asked.headers.get('Authorization')?.replace('Bearer ', '') ?? '';
    const memberId = this.sessions.get(token);
    if (memberId === undefined) return refused(401, 'sign_in_required');
    const key = asked.headers.get('Idempotency-Key');
    if (key === null) return refused(400, 'repeat_key_required');
    const what = createHash('sha256').update(`${asked.route}\n${asked.body}`).digest('hex');
    const first = this.#first.get(key);
    if (first !== undefined) {
      return first.what === what ? first.said : refused(409, 'repeat_key_reused');
    }
    const said = this.#act(memberId, asked, token);
    // A refusal is taken back with all that it did, and leaves the key free.
    if (said[0] === 200) this.#first.set(key, { what, said });
    return said;
  }

  #act(memberId: string, asked: Asked, token: string): Said {
    const now = this.#clock.elapsed();
    if (asked.route === 'PUT /v1/me/step-up-secret') {
      const { secret } = JSON.parse(asked.body) as { secret: string };
      if (Buffer.from(secret, 'base64').length !== 32) return refused(422, 'bad_secret');
      const since = now - (this.signedInAt.get(token) ?? -Infinity);
      if (since > REGISTER_MS) return refused(409, 'step_up_reregister_refused');
      this.secrets.set(memberId, secret);
      return [200, { registered_at: '2027-03-08T06:12:49Z' }];
    }
    if (asked.route === 'POST /v1/step-up/challenge') {
      if (!this.secrets.has(memberId)) return refused(409, 'step_up_not_registered');
      const lately = [...this.#challenges.values()].filter(
        (one) => one.memberId === memberId && now - one.at < HOUR,
      );
      if (lately.length >= PER_HOUR) {
        return refused(429, 'too_many_challenges', { retry_after_seconds: 600 });
      }
      const [id, nonce] = [randomUUID(), randomBytes(32).toString('base64')];
      this.#challenges.set(id, { nonce, memberId, at: now, isUsed: false });
      return [200, { challenge_id: id, nonce, expires_at: '2027-03-08T06:14:49Z' }];
    }
    return this.#prove(memberId, asked, now) ?? this.#do(asked);
  }

  #do({ body }: Asked): Said {
    if (this.refusal !== null) return this.refusal;
    this.done.push(body);
    return [200, { ok: true }];
  }

  #prove(memberId: string, { route, headers, body }: Asked, now: number): Said | null {
    const [id, proof] = [headers.get('X-Step-Up-Challenge'), headers.get('X-Step-Up-Proof')];
    if (id === null || proof === null) return refused(403, 'step_up_required');
    const challenge = this.#challenges.get(id);
    if (challenge?.memberId !== memberId) return refused(403, 'step_up_invalid');
    if (challenge.isUsed) return refused(403, 'step_up_replayed');
    challenge.isUsed = true;
    if (now - challenge.at > CHALLENGE_MS) return refused(403, 'step_up_expired');
    const hash = createHash('sha256').update(body, 'utf8').digest('hex');
    const text = [challenge.nonce, ...route.split(' '), hash].join('\n');
    const secret = Buffer.from(this.secrets.get(memberId) ?? '', 'base64');
    const right = createHmac('sha256', secret).update(text, 'utf8').digest('base64');
    return proof === right ? null : refused(403, 'step_up_invalid');
  }
}

export const settle = () => new Promise<void>((done) => setImmediate(done));
const PROBE = '/v1/step-up/probe';

/** The app's sign-in, its client and its step-up on one phone, and a server that checks proofs. */
export function aPhoneThatConfirms() {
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
export const quiet = async () => {
  for (let turns = 0; turns < 30; turns += 1) await settle();
};

/** Anna has signed in, and the server holds the secret of her phone. */
export async function readyToConfirm() {
  const world = aPhoneThatConfirms();
  const app = await world.open();
  await world.signIn(app);
  return { ...world, app };
}
type Ready = Awaited<ReturnType<typeof readyToConfirm>>;

export const actionOf = ({ app }: Pick<Ready, 'app'>, body: unknown = { kind: 'synthetic' }) =>
  app.stepUp.action('post', PROBE, { body });
/** The button is pressed, the phone unlocked where that is asked for, and the request sent. */
export async function press({ app }: Pick<Ready, 'app'>, action = actionOf({ app })) {
  if (await action.needsUnlock()) app.unlock();
  return action.send();
}
/** For `arriving` and `leaving`: the connection is lost there. */
export const cutTheLine = () => {
  throw new TypeError('Network request failed');
};
