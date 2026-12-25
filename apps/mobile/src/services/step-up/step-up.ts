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

/** What is known of a risky action until the server has said what became of it. */
interface Act {
  /** The same as long as nobody knows whether it was done, so that it is done once. */
  readonly repeatKey: string;
  /** Under which a challenge was asked for that has not come. The same one comes again. */
  challengeKey: string | null;
  /** The headers that went with it, for as long as nobody has said what became of it. */
  proof: Readonly<Record<string, string>> | null;
  /** How often in a row a new challenge was answered as the server does not know it. */
  strange: number;
}

/** One risky action. A page keeps it until it is done or given up, and presses it again. */
export interface RiskyAction<Given> {
  /**
   * Asked each time that the button is pressed: whether the member has to unlock the phone first.
   * For two minutes after an unlock that was made for this very action, none more is needed. Fails
   * with `SignInFirst` where no unlock would help.
   */
  needsUnlock(): Promise<boolean>;
  /**
   * Fails with the word of the server, with `NoAnswer` or with `SignInFirst`. Sent once more after
   * no answer, the very same request goes again, and nothing is done twice.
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
  action<M extends Method, R extends RouteWith<M>>(
    method: M,
    route: R,
    request: Pick<Request<M, R>, 'body'>,
  ): RiskyAction<Answer<M, R>>;
  /** From here on it hears of the sign-ins. Gives what ends that. */
  start(): () => void;
}

export function createStepUp(parts: StepUpParts): StepUp {
  const { server, keys, auth, lock, clock, random, sha256, onContact } = parts;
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
  /**
   * The key under which a secret goes to the server is its name here. Another name now means that a
   * sign-in has brought another secret meanwhile, and that one is left alone.
   */
  const mark = (memberId: string, repeatKey: string, standing: StepUpEntry['standing']) =>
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
        await mark(memberId, entry.repeatKey, standing);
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

  const newAct = (): Act => ({
    ...{ repeatKey: random.uuid(), challengeKey: null, proof: null, strange: 0 },
  });

  async function newChallenge(memberId: string, act: Act) {
    act.challengeKey ??= random.uuid();
    try {
      const challenge = await server.send('post', '/v1/step-up/challenge', {
        as: { member: memberId },
        repeatKey: act.challengeKey,
      });
      act.challengeKey = null;
      return challenge;
    } catch (error) {
      if (!saysNothing(error)) act.challengeKey = null;
      throw error;
    }
  }

  /** The secret is read here alone, for one proof, and nothing keeps it. */
  async function proofFor(
    memberId: string,
    { challenge_id, nonce }: { challenge_id: string; nonce: string },
    sent: SentRequest,
  ) {
    const entry = await read(memberId);
    if (entry === null) throw new SignInFirst();
    return {
      'X-Step-Up-Challenge': challenge_id,
      'X-Step-Up-Proof': await proofOf(entry.secret, nonce, sent, sha256),
    };
  }

  /** The server has another secret than the one of this name, or none. A newer one may be good. */
  async function signInFirst(memberId: string, used: string | undefined): Promise<never> {
    if (used !== undefined) await mark(memberId, used, 'useless');
    throw new SignInFirst();
  }

  return {
    action(method, route, { body }) {
      const { memberId } = auth.state();
      let act = newAct();
      /** How often the member had unlocked when the button was pressed. Only a later one counts. */
      let before = lock.unlocks();
      /** By `elapsed`. */
      let unlockedAt = -Infinity;
      const isFresh = () => clock.elapsed() - unlockedAt < FRESH_MS;

      async function once(whose: string, isNew: boolean) {
        const challenge = isNew ? await newChallenge(whose, act) : null;
        const prove = async (sent: SentRequest) => {
          if (challenge !== null) act.proof = await proofFor(whose, challenge, sent);
          return act.proof ?? {};
        };
        const request = { as: { member: whose }, repeatKey: act.repeatKey, body, prove };
        return server.send(method, route, request as never);
      }

      return {
        async needsUnlock() {
          if (memberId === null) throw new SignInFirst();
          await mustBeReady(memberId);
          before = lock.unlocks();
          return !isFresh();
        },
        async send() {
          if (lock.unlocks() > before) unlockedAt = clock.elapsed();
          if (memberId === null || !isFresh()) throw new NotUnlocked();
          // Its name alone: the secret stays in the key store until a proof is made. A key store that
          // is silent for a moment stops no request that is only sent once more.
          const used = (await read(memberId).catch(() => null))?.repeatKey;
          for (let isAgain = false; ; isAgain = true) {
            const isNew = act.proof === null;
            try {
              const given = await once(memberId, isNew);
              // Done. The same once more is another action, with an unlock of its own.
              [act, unlockedAt] = [newAct(), -Infinity];
              return given;
            } catch (error) {
              if (saysNothing(error)) throw error;
              const { code } = error as ServerError;
              if (code === 'step_up_not_registered') return signInFirst(memberId, used);
              if (!USED_UP.includes(code)) {
                // It was surely not done, and the server may keep that answer under its key.
                act = newAct();
                throw error;
              }
              act.proof = null;
              if (isNew && code === 'step_up_invalid') act.strange += 1;
              if (act.strange > 1) {
                act.strange = 0;
                return signInFirst(memberId, used);
              }
              // Once more by itself, where the unlock was just now.
              if (isAgain || !isFresh()) throw error;
            }
          }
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
