import type { Answer, Client, Method, Request, RouteWith, SentRequest } from '@/network/client';
import { ServerError } from '@/network/errors';
import type { AppLock } from '@/services/app-lock/app-lock';
import type { Auth, SignedIn } from '@/services/auth/auth';
import { openEntries, type StepUpEntry } from '@/services/auth/entries';
import { toBase64 } from '@/services/sync/base64';
import type { EngineClock } from '@/services/sync/scheduler';
import { inTime } from '@/storage/key-manager';
import type { KeyStore, Random, Sha256 } from '@/storage/ports';

import { proofOf } from './proof';

/**
 * So long an unlock counts for the action that it was asked for. The server takes the answer to a
 * challenge for as long (security.md, section 10).
 */
export const FRESH_MS = 2 * 60 * 1000;
const SECRET_BYTES = 32;

/** The phone was not unlocked for this action, so nothing was sent. */
export class NotUnlocked extends Error {
  constructor() {
    super('The phone was not unlocked for this action.');
    this.name = 'NotUnlocked';
  }
}

/** The server holds no secret of this phone, or another one. A sign-in with a code brings one. */
export class SignInFirst extends Error {
  constructor() {
    super('A sign-in with a code comes first.');
    this.name = 'SignInFirst';
  }
}

/** After these the challenge is used up, and the action was not done. */
const USED_UP = ['step_up_expired', 'step_up_replayed', 'step_up_invalid'];
/** These are said of the session, before anybody looks at what is asked. */
const OF_THE_SESSION = ['member_switched_off', 'frozen', 'phone_replaced', 'phone_lost'];

/** Nobody has said what became of the request, so the very same one can go again. */
const saysNothing = (error: unknown): boolean =>
  !(error instanceof ServerError) ||
  error.status === 401 ||
  error.status >= 500 ||
  OF_THE_SESSION.includes(error.code);

/** One risky action, until the server has said what became of it. */
interface Act {
  readonly memberId: string;
  /** Who asks for it, and everything that is sent. The same once more is the same action. */
  readonly what: string;
  readonly repeatKey: string;
  /** When the member unlocked the phone for it, by `elapsed`. */
  unlockedAt: number;
  /** Under which a challenge was asked for that has not come. The same one comes again. */
  challengeKey: string | null;
  /** The headers that went with it, for as long as nobody has said what became of it. */
  proof: Readonly<Record<string, string>> | null;
  /** How often in a row a new challenge was answered as the server does not know it. */
  strange: number;
}

export interface Confirmation<Given> {
  /**
   * Whether the member has to unlock the phone before it is sent. For two minutes after an unlock
   * that was made for this very action, none more is asked for.
   */
  readonly needsUnlock: boolean;
  /**
   * Fails with the word of the server, with `NoAnswer` or with `SignInFirst`. Whatever it was, the
   * member can press the button again, and nothing is ever done twice.
   */
  send(): Promise<Given>;
}

export interface StepUpParts {
  readonly server: Pick<Client, 'send'>;
  readonly keys: KeyStore;
  readonly auth: Pick<Auth, 'state' | 'subscribe' | 'onSignedIn' | 'installId' | 'accessToken'>;
  readonly lock: Pick<AppLock, 'unlocks'>;
  readonly clock: Pick<EngineClock, 'elapsed'>;
  readonly random: Random;
  readonly sha256: Sha256;
  /** Calls back each time that the server was reached. Gives what ends that. */
  readonly onContact: (act: () => void) => () => void;
}

/**
 * Shows the server that a risky action comes from a phone that its member has just unlocked
 * (security.md, section 3). The secret for it is made at each sign-in with a code, and is used
 * after an unlock alone, for one proof.
 */
export interface StepUp {
  /**
   * Called each time that the button of the action is pressed. Fails with `SignInFirst` where no
   * unlock would help, and then nobody is asked for one.
   */
  begin<M extends Method, R extends RouteWith<M>>(
    method: M,
    route: R,
    request: Pick<Request<M, R>, 'body'>,
  ): Promise<Confirmation<Answer<M, R>>>;
  /** From here on it hears of the sign-ins. Gives what ends that. */
  start(): () => void;
}

export function createStepUp(parts: StepUpParts): StepUp {
  const { server, keys, auth, lock, clock, random, sha256, onContact } = parts;
  let last: Act | null = null;
  /** Who is signing in, and the token that they had before: the session of it counts, not theirs. */
  let arriving: { readonly memberId: string; readonly before: string | null } | null = null;
  /** Of whom nothing waits to be registered, so that no contact looks into the key store. */
  let settled: string | null = null;

  /** Each in its own row, one after the other: what writes the entry, and what asks the server. */
  function row() {
    let turn: Promise<unknown> = Promise.resolve();
    return (work: () => Promise<void>): Promise<void> => {
      const next = turn.then(work);
      turn = next.catch(() => undefined);
      return next;
    };
  }
  const [writeInTurn, registerInTurn] = [row(), row()];

  const entries = () => openEntries(keys, auth.installId());
  const read = (memberId: string) => inTime(entries().readOf('step-up', memberId));
  const write = (memberId: string, entry: StepUpEntry) =>
    inTime(entries().writeOf('step-up', memberId, entry));
  /** Not where a sign-in has brought another secret meanwhile. */
  const mark = (memberId: string, { repeatKey }: StepUpEntry, standing: StepUpEntry['standing']) =>
    writeInTurn(async () => {
      const now = await read(memberId);
      if (now?.repeatKey === repeatKey) await write(memberId, { ...now, standing });
    });

  /** Until none waits any more: the member can sign in once more while the server is asked. */
  const register = (memberId: string) =>
    registerInTurn(async () => {
      for (;;) {
        const entry = await read(memberId);
        if (entry?.standing !== 'waiting') break;
        let standing: StepUpEntry['standing'] = 'registered';
        try {
          await server.send('put', '/v1/me/step-up-secret', {
            as: { member: memberId },
            repeatKey: entry.repeatKey,
            body: { secret: entry.secret },
          });
        } catch (error) {
          if (saysNothing(error)) throw error;
          // The ten minutes are over. It would be refused the same way each time.
          standing = 'useless';
        }
        await mark(memberId, entry, standing);
      }
      settled = memberId;
    });

  /** Written down before it is sent. The sign-in waits for this, and nothing here can fail it. */
  const signedIn = ({ memberId }: SignedIn): Promise<void> =>
    writeInTurn(async () => {
      const secret = toBase64(random.bytes(SECRET_BYTES));
      await write(memberId, { secret, repeatKey: random.uuid(), standing: 'waiting' });
      settled = null;
      arriving = { memberId, before: auth.accessToken(memberId) };
    }).catch(() => undefined);

  /** The server holds the secret of this phone, as far as the phone knows. */
  async function mustBeReady(memberId: string): Promise<void> {
    if ((await read(memberId))?.standing === 'waiting') await register(memberId);
    if ((await read(memberId))?.standing !== 'registered') throw new SignInFirst();
  }

  async function newChallenge(act: Act): Promise<{ id: string; nonce: string }> {
    act.challengeKey ??= random.uuid();
    try {
      const { challenge_id: id, nonce } = await server.send('post', '/v1/step-up/challenge', {
        as: { member: act.memberId },
        repeatKey: act.challengeKey,
      });
      act.challengeKey = null;
      return { id, nonce };
    } catch (error) {
      if (!saysNothing(error)) act.challengeKey = null;
      throw error;
    }
  }

  /** The server has another secret than this phone, or none. */
  async function signInFirst(act: Act): Promise<never> {
    act.strange = 0;
    const entry = await read(act.memberId);
    if (entry !== null) await mark(act.memberId, entry, 'useless');
    throw new SignInFirst();
  }

  async function send<Given>(
    act: Act,
    ask: (
      prove: (sent: SentRequest) => Promise<Readonly<Record<string, string>>>,
    ) => Promise<Given>,
    isFresh: () => boolean,
  ): Promise<Given> {
    for (let isAgain = false; ; isAgain = true) {
      const isNew = act.proof === null;
      try {
        const challenge = isNew ? await newChallenge(act) : null;
        const given = await ask(async (sent) => {
          if (challenge !== null) {
            const entry = await read(act.memberId);
            if (entry === null) throw new SignInFirst();
            act.proof = {
              'X-Step-Up-Challenge': challenge.id,
              'X-Step-Up-Proof': await proofOf(entry.secret, challenge.nonce, sent, sha256),
            };
          }
          return act.proof ?? {};
        });
        if (last === act) last = null;
        return given;
      } catch (error) {
        if (saysNothing(error)) throw error;
        const { code } = error as ServerError;
        act.proof = null;
        if (code === 'step_up_not_registered') return signInFirst(act);
        if (!USED_UP.includes(code)) {
          // It was surely not done. The next try is another action.
          if (last === act) last = null;
          throw error;
        }
        if (isNew && code === 'step_up_invalid') act.strange += 1;
        if (act.strange > 1) return signInFirst(act);
        // Once more by itself, where the unlock was just now.
        if (isAgain || !isFresh()) throw error;
      }
    }
  }

  return {
    async begin(method, route, { body }) {
      const { memberId } = auth.state();
      if (memberId === null) throw new SignInFirst();
      await mustBeReady(memberId);
      const what = JSON.stringify([memberId, method, route, body]);
      const act: Act =
        last?.what === what
          ? last
          : {
              ...{ memberId, what, repeatKey: random.uuid(), unlockedAt: -Infinity },
              ...{ challengeKey: null, proof: null, strange: 0 },
            };
      last = act;
      const unlocks = lock.unlocks();
      const isFresh = () => clock.elapsed() - act.unlockedAt < FRESH_MS;
      return {
        needsUnlock: !isFresh(),
        async send() {
          if (lock.unlocks() > unlocks) act.unlockedAt = clock.elapsed();
          if (!isFresh()) throw new NotUnlocked();
          const { repeatKey } = act;
          const request = { as: { member: memberId }, repeatKey, body };
          return send(
            act,
            (prove) => server.send(method, route, { ...request, prove } as never),
            isFresh,
          );
        },
      };
    },

    start() {
      const tryToRegister = (memberId: string) => void register(memberId).catch(() => undefined);
      const stops = [
        auth.onSignedIn(signedIn),
        auth.subscribe(() => {
          if (arriving === null || auth.accessToken(arriving.memberId) === arriving.before) return;
          const { memberId } = arriving;
          arriving = null;
          tryToRegister(memberId);
        }),
        onContact(() => {
          const { memberId } = auth.state();
          if (memberId !== null && memberId !== settled) tryToRegister(memberId);
        }),
      ];
      return () => stops.forEach((stop) => stop());
    },
  };
}
