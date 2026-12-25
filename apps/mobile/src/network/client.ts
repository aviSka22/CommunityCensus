import { errorFrom, NoAnswer, NoSignIn, ServerError } from './errors';
import type { paths } from './generated/api-types';

export type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
type Json<T> = T extends { content: { 'application/json': infer Body } } ? Body : undefined;
type BodyOf<O> = O extends { requestBody: infer Asked } ? Json<Asked> : undefined;
type QueryOf<O> = O extends { parameters: { query?: infer Query } } ? NonNullable<Query> : never;
type AnswerOf<O> = O extends { responses: infer Given }
  ? {
      [Status in keyof Given]: Status extends 200 | 201 | 202 | 204 ? Json<Given[Status]> : never;
    }[keyof Given]
  : never;

/** The routes of the contract that take this method. */
export type RouteWith<M extends Method> = {
  [Route in keyof paths]: paths[Route][M] extends undefined ? never : Route;
}[keyof paths];

export type Answer<M extends Method, R extends RouteWith<M>> = AnswerOf<paths[R][M]>;

/** Who the server is told is asking. A route that anyone may call is asked as nobody. */
export type Asker =
  | 'member'
  | 'nobody'
  /** This member and no other. Where someone else has signed in since, nothing is asked. */
  | { readonly member: string }
  /** An upload credential, alone: no session goes with it (security.md, section 4). */
  | { readonly uploadCredential: string };

/** A request as it leaves the phone. */
export interface SentRequest {
  /** In capital letters. */
  readonly method: string;
  /** From `/v1/` on, without the address of the server and without a question. */
  readonly path: string;
  /** The very text that is sent, before it is packed. Empty where there is none. */
  readonly body: string;
}

export type Request<M extends Method, R extends RouteWith<M>> = {
  readonly as: Asker;
  /** Only for repeating a write whose answer was lost. Every other write gets a new key. */
  readonly repeatKey?: string;
  /** The one status that counts as an answer, for a route where nothing less may pass. */
  readonly status?: 200;
  /** Stands in the address, which is logged: a number, a code or an ID, and nothing of a person. */
  readonly query?: QueryOf<paths[R][M]>;
  /** The body goes in few bytes, where the client can make them. For the one large body: a batch. */
  readonly packed?: boolean;
  /**
   * Gives the headers that vouch for this very request (S19). It is asked once: after a renewal of
   * the session the same request goes again, with the same headers.
   */
  readonly prove?: (sent: SentRequest) => Promise<Readonly<Record<string, string>>>;
  /** Ends the request before its time. That is `stopped`, and no failure of the network. */
  readonly signal?: AbortSignal;
} & (BodyOf<paths[R][M]> extends undefined
  ? { readonly body?: never }
  : { readonly body: BodyOf<paths[R][M]> });

/** What the sign-in service holds. The client only asks for it. */
export interface Credentials {
  installId(): string;
  /** Of whoever is signed in. Where a member is named, theirs or none. */
  accessToken(memberId?: string): string | null;
  /** A new access token in place of the refused one, or null where there is no session. */
  renew(refused: string): Promise<string | null>;
  /**
   * Renews the token first where its time is nearly over, one renewal for all who ask meanwhile.
   * It fails only with the server's word that the session is over: any other trouble leaves the
   * token that there is, and the request finds out.
   */
  renewIfDue?(memberId?: string): Promise<void>;
}

export interface ClientParts {
  readonly baseUrl: string;
  /** What the server's log says of the phone: the app's version and build, and the system. */
  readonly appVersion: string;
  readonly appBuild: string;
  readonly platform: 'android' | 'ios';
  readonly osVersion: string;
  readonly credentials: Credentials;
  readonly newKey: () => string;
  readonly fetch: typeof globalThis.fetch;
  /** Without it every body goes as it is. */
  readonly gzip?: (text: string) => Uint8Array;
}

export interface Client {
  send<M extends Method, R extends RouteWith<M>>(
    method: M,
    route: R,
    request: Request<M, R>,
  ): Promise<Answer<M, R>>;
}

/** The address of a question. What is not given is left out. */
function addressOf(route: string, query: object = {}): string {
  const given = Object.entries(query)
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([name, value]) => `${name}=${encodeURIComponent(String(value))}`);
  return given.length === 0 ? route : `${route}?${given.join('&')}`;
}

/**
 * Village networks are slow. The sync engine waits as long (sync-protocol section 8), and the server
 * sets its own limits by it (section 6).
 */
export const TIME_LIMIT_MS = 30_000;

/** Waits no longer for it once the request is ended from outside. */
function unlessStopped<T>(work: Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  if (signal === undefined) return work;
  const stopped = new Promise<never>((_ends, fail) => {
    const end = () => fail(new NoAnswer('stopped'));
    if (signal.aborted) end();
    else signal.addEventListener('abort', end, { once: true });
  });
  return Promise.race([work, stopped]);
}

interface Sent {
  readonly method: Method;
  readonly address: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string | Uint8Array | undefined;
  readonly good: number | undefined;
  readonly signal: AbortSignal | undefined;
}

/** The one way to the census server. Every error is a `ServerError` or a `NoAnswer`. */
export function createClient(parts: ClientParts): Client {
  const { credentials } = parts;

  async function ask(
    url: string,
    init: RequestInit,
    outside?: AbortSignal,
  ): Promise<{ status: number; text: string }> {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), TIME_LIMIT_MS);
    const end = () => stop.abort();
    outside?.addEventListener('abort', end);
    try {
      if (outside?.aborted === true) throw new NoAnswer('stopped');
      // Also where the phone does not heed the signal: a request that never ends would be the last.
      const response = await unlessStopped(
        parts.fetch(url, { ...init, signal: stop.signal }),
        stop.signal,
      );
      return { status: response.status, text: await unlessStopped(response.text(), stop.signal) };
    } catch {
      // The reason that the phone gives can name the address, so it goes nowhere.
      if (outside?.aborted === true) throw new NoAnswer('stopped');
      throw new NoAnswer(stop.signal.aborted ? 'too_slow' : 'out_of_reach');
    } finally {
      clearTimeout(timer);
      outside?.removeEventListener('abort', end);
    }
  }

  async function tokenOf(as: Asker, signal: AbortSignal | undefined): Promise<string | null> {
    if (as === 'nobody' || (as !== 'member' && !('member' in as))) return null;
    const tokenNow = () =>
      as === 'member' ? credentials.accessToken() : credentials.accessToken(as.member);
    let token = tokenNow();
    if (token !== null && credentials.renewIfDue !== undefined) {
      const memberId = as === 'member' ? undefined : as.member;
      await unlessStopped(credentials.renewIfDue(memberId), signal);
      // Someone else may have signed in meanwhile.
      token = tokenNow();
    }
    if (token === null && as !== 'member') throw new NoSignIn();
    return token;
  }

  async function once({ method, address, headers, body, good, signal }: Sent): Promise<unknown> {
    const { status, text } = await ask(
      parts.baseUrl + address,
      {
        method: method.toUpperCase(),
        headers,
        credentials: 'omit',
        ...(body === undefined ? {} : { body: body as BodyInit }),
      },
      signal,
    );
    if (status === 204 && good === undefined) return undefined;
    let said: unknown;
    try {
      said = JSON.parse(text);
    } catch {
      // The page of a hotel's network, for example.
      throw new NoAnswer('unreadable');
    }
    if (status === good || (good === undefined && status >= 200 && status < 300)) return said;
    throw errorFrom(status, said);
  }

  return {
    async send(method, route, request) {
      const { as, repeatKey, status, query, body, packed = false, prove, signal } = request;
      const token = await tokenOf(as, signal);
      const text = body === undefined ? undefined : JSON.stringify(body);
      const gzip = packed ? parts.gzip : undefined;
      const headers: Record<string, string> = {
        Accept: 'application/json',
        'X-App-Version': parts.appVersion,
        'X-App-Build': parts.appBuild,
        'X-Platform': parts.platform,
        'X-OS-Version': parts.osVersion,
        'X-Install-Id': credentials.installId(),
      };
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      if (gzip !== undefined) headers['Content-Encoding'] = 'gzip';
      // The same key for the retry below: the first try was refused, or is the same act.
      if (method !== 'get') headers['Idempotency-Key'] = repeatKey ?? parts.newKey();
      if (typeof as === 'object' && 'uploadCredential' in as) {
        headers['X-Upload-Credential'] = as.uploadCredential;
      }
      const address = addressOf(route, query);
      if (prove !== undefined) {
        // The path as it is sent, and not the name that the contract has for the route.
        const path = address.replace(/\?.*$/, '');
        const shown = { method: method.toUpperCase(), path, body: text ?? '' };
        Object.assign(headers, await prove(shown));
      }

      const sent = {
        ...{ method, address, good: status, signal },
        body: text === undefined || gzip === undefined ? text : gzip(text),
      };

      const askAs = (bearer: string | null) =>
        once({
          ...sent,
          headers: bearer === null ? headers : { ...headers, Authorization: `Bearer ${bearer}` },
        });
      try {
        return (await askAs(token)) as never;
      } catch (error) {
        const refused = error instanceof ServerError && error.code === 'sign_in_required';
        if (!refused || token === null) throw error;
        const renewed = await unlessStopped(credentials.renew(token), signal);
        if (renewed === null) throw error;
        return (await askAs(renewed)) as never;
      }
    },
  };
}
