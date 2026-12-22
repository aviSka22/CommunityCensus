import { errorFrom, NoAnswer, ServerError } from './errors';
import type { paths } from './generated/api-types';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
type Json<T> = T extends { content: { 'application/json': infer Body } } ? Body : undefined;
type BodyOf<O> = O extends { requestBody: infer Asked } ? Json<Asked> : undefined;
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
export type Asker = 'member' | 'nobody';

export type Request<M extends Method, R extends RouteWith<M>> = {
  readonly as: Asker;
  /** Only for repeating a write whose answer was lost. Every other write gets a new key. */
  readonly repeatKey?: string;
} & (BodyOf<paths[R][M]> extends undefined
  ? { readonly body?: never }
  : { readonly body: BodyOf<paths[R][M]> });

/** What the sign-in service holds. The client only asks for it. */
export interface Credentials {
  installId(): string;
  accessToken(): string | null;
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

/** Village networks are slow. The sync engine waits as long (sync-protocol section 8). */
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

  async function once(
    method: Method,
    route: string,
    headers: Record<string, string>,
    body: unknown,
  ): Promise<unknown> {
    const { status, text } = await ask(parts.baseUrl + route, {
      method: method.toUpperCase(),
      headers,
      credentials: 'omit',
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (status === 204) return undefined;
    let said: unknown;
    try {
      said = JSON.parse(text);
    } catch {
      // The page of a hotel's network, for example.
      throw new NoAnswer('unreadable');
    }
    if (status >= 200 && status < 300) return said;
    throw errorFrom(status, said);
  }

  return {
    async send(method, route, { as, repeatKey, body }) {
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

      const token = as === 'member' ? credentials.accessToken() : null;
      const askAs = (bearer: string | null) =>
        once(
          method,
          route,
          bearer === null ? headers : { ...headers, Authorization: `Bearer ${bearer}` },
          body,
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
