import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';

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
  /** When each member signed in with a code, by `clock`. */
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
  readonly #clock: { elapsed(): number };
  readonly #challenges = new Map<string, Challenge>();
  readonly #first = new Map<string, { readonly what: string; readonly said: Said }>();

  constructor(clock: { elapsed(): number }) {
    this.#clock = clock;
  }

  signIn(memberId: string, token: string): void {
    this.sessions.set(token, memberId);
    this.signedInAt.set(memberId, this.#clock.elapsed());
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
    const [status, body] = this.#answer(asked);
    this.leaving(asked);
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
    const said = this.#act(memberId, asked);
    // A refusal is taken back with all that it did, and leaves the key free.
    if (said[0] === 200) this.#first.set(key, { what, said });
    return said;
  }

  #act(memberId: string, asked: Asked): Said {
    const now = this.#clock.elapsed();
    if (asked.route === 'PUT /v1/me/step-up-secret') {
      const { secret } = JSON.parse(asked.body) as { secret: string };
      if (Buffer.from(secret, 'base64').length !== 32) return refused(422, 'bad_secret');
      const since = now - (this.signedInAt.get(memberId) ?? -Infinity);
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
