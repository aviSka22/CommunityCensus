import { errorFrom, NoAnswer, NoSignIn, ServerError } from './errors';
import type { paths } from './generated/api-types';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
type Json<T> = T extends { content: { 'application/json': infer Body } } ? Body : undefined;
type BodyOf<O> = O extends { requestBody: infer Asked } ? Json<Asked> : undefined;
type QueryOf<O> = O extends { parameters: { query?: infer Query } } ? NonNullable<Query> : never;
type AnswerOf<O> = O extends { responses: infer Given }
  ? {
      [Status in keyof Given]: Status extends 200 | 201 | 202 | 204 ? Json<Given[Status]> : never;
    }[keyof Given]
  : never;

/** The routes of the contract that take this method. */
type RouteWith<M extends Method> = {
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

export type Request<M extends Method, R extends RouteWith<M>> = {
  readonly as: Asker;
  /** Only for repeating a write whose answer was lost. Every other write gets a new key. */
  readonly repeatKey?: string;
  /** The one status that counts as an answer, for a route where nothing less may pass. */
  readonly status?: 200;
  /** Stands in the address, which is logged: a number, a code or an ID, and nothing of a person. */
  readonly query?: QueryOf<paths[R][M]>;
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

/** The one way to the census server. Every error is a `ServerError` or a `NoAnswer`. */
export function createClient(parts: ClientParts): Client {
  const { credentials } = parts;

  async function ask(url: string, init: RequestInit): Promise<{ status: number; text: string }> {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), TIME_LIMIT_MS);
    try {
      const response = await parts.fetch(url, { ...init, signal: stop.signal });
      return { status: response.status, text: await response.text() };
    } catch {
      // The reason that the phone gives can name the address, so it goes nowhere.
      throw new NoAnswer(stop.signal.aborted ? 'too_slow' : 'out_of_reach');
    } finally {
      clearTimeout(timer);
    }
  }

  function tokenOf(as: Asker): string | null {
    if (as === 'member') return credentials.accessToken();
    if (as === 'nobody' || !('member' in as)) return null;
    const token = credentials.accessToken(as.member);
    if (token === null) throw new NoSignIn();
    return token;
  }

  async function once(
    method: Method,
    route: string,
    headers: Record<string, string>,
    body: unknown,
    good?: number,
  ): Promise<unknown> {
    const { status, text } = await ask(parts.baseUrl + route, {
      method: method.toUpperCase(),
      headers,
      credentials: 'omit',
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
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
    async send(method, route, { as, repeatKey, status, query, body }) {
      const token = tokenOf(as);
      const headers: Record<string, string> = {
        Accept: 'application/json',
        'X-App-Version': parts.appVersion,
        'X-App-Build': parts.appBuild,
        'X-Platform': parts.platform,
        'X-OS-Version': parts.osVersion,
        'X-Install-Id': credentials.installId(),
      };
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      // The same key for the retry below: the first try was refused, or is the same act.
      if (method !== 'get') headers['Idempotency-Key'] = repeatKey ?? parts.newKey();
      if (typeof as === 'object' && 'uploadCredential' in as) {
        headers['X-Upload-Credential'] = as.uploadCredential;
      }

      const askAs = (bearer: string | null) =>
        once(
          method,
          addressOf(route, query),
          bearer === null ? headers : { ...headers, Authorization: `Bearer ${bearer}` },
          body,
          status,
        );
      try {
        return (await askAs(token)) as never;
      } catch (error) {
        const refused = error instanceof ServerError && error.code === 'sign_in_required';
        if (!refused || token === null) throw error;
        const renewed = await credentials.renew(token);
        if (renewed === null) throw error;
        return (await askAs(renewed)) as never;
      }
    },
  };
}
