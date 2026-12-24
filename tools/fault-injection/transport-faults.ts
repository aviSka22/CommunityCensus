/** A `fetch` over a real connection to the server, on a network that fails when a test says so. */
import { request, type RequestOptions } from 'node:https';
import { gunzipSync, gzipSync } from 'node:zlib';

export type NetworkFault =
  /** There is no network. Nothing leaves the phone. */
  | 'no-connection'
  /** It goes while the phone is sending. The server never has the whole request. */
  | 'lost-while-sending'
  /** It goes when the server has done its work and before the phone hears of it. */
  | 'cut-before-reply'
  /** The reply comes later than the phone waits. */
  | 'timeout'
  /** Half of the reply comes, and nothing says that there was more. */
  | 'partial-reply';

/** One request that left the phone, and what the server said to it, whatever the phone heard. */
export interface Exchange {
  readonly path: string;
  readonly headers: Readonly<Record<string, string>>;
  /** Unpacked, where the phone had packed it. */
  readonly body: string;
  /** As many as go over the network. */
  readonly bytes: number;
  /** Null until a whole reply has come. */
  status: number | null;
  reply: string;
}

/**
 * All of it is with the server, or the whole reply is with the phone. `unheard`: the reply has come
 * and the phone goes on waiting for it.
 */
export type Passed = 'asked' | 'answered' | 'unheard';

export interface Hooks {
  /** What happens to this request, before it leaves. */
  readonly nextFault?: (exchange: Exchange) => NetworkFault | null;
  /** The body as it leaves, unpacked, for a test that damages it on the way. */
  readonly onTheWay?: (body: string) => string;
  /** The reply as the phone hears it. */
  readonly onTheWayBack?: (reply: string) => string;
  /** The request leaves the phone. */
  readonly leaving?: (exchange: Exchange) => void;
  readonly passed?: (what: Passed) => void;
}

type Address = Pick<RequestOptions, 'host' | 'port' | 'ca' | 'servername'>;

export function throughNetwork(at: Address, hooks: Hooks = {}): typeof globalThis.fetch {
  return async (url, { method = 'GET', headers = {}, body, signal } = {}) => {
    const given = headers as Record<string, string>;
    const isPacked = given['Content-Encoding'] === 'gzip';
    // The phone's own bytes leave it. They are packed here only where a test has changed them.
    const own = Buffer.from((body ?? '') as string);
    const said = (isPacked ? gunzipSync(own) : own).toString('utf8');
    const changed = hooks.onTheWay?.(said) ?? said;
    const sent = changed === said ? own : isPacked ? gzipSync(changed) : Buffer.from(changed);
    const { hostname, pathname, search } = new URL(String(url));
    const exchange: Exchange = {
      path: pathname + search,
      headers: given,
      body: changed,
      bytes: sent.length,
      status: null,
      reply: '',
    };
    const fault = hooks.nextFault?.(exchange) ?? null;
    if (fault === 'no-connection') throw new TypeError('There is no network.');
    hooks.leaving?.(exchange);

    return new Promise<Response>((resolve, reject) => {
      const lost = () => reject(new TypeError('The connection was lost.'));
      const asked = request({
        ...at,
        path: exchange.path,
        method,
        // A connection of its own for each request, as after every pause of a phone.
        agent: false,
        headers: { ...exchange.headers, Host: hostname, 'Content-Length': sent.length },
        ...(signal ? { signal } : {}),
      });
      asked.on('error', reject);
      // The phone has given up. It may be that nothing is left on the line to fail.
      signal?.addEventListener('abort', lost, { once: true });
      asked.on('response', (reply) => {
        if (fault === 'cut-before-reply') {
          asked.destroy();
          lost();
          return;
        }
        const parts: Buffer[] = [];
        reply.on('data', (part: Buffer) => parts.push(part));
        reply.on('error', reject);
        reply.on('end', () => {
          const text = Buffer.concat(parts).toString('utf8');
          const status = reply.statusCode ?? 0;
          Object.assign(exchange, { status, reply: text });
          if (fault === 'timeout') return hooks.passed?.('unheard');
          const whole = hooks.onTheWayBack?.(text) ?? text;
          const heard = fault === 'partial-reply' ? whole.slice(0, whole.length / 2) : whole;
          hooks.passed?.('answered');
          resolve(new Response(status === 204 ? null : heard, { status }));
        });
      });
      if (fault === 'lost-while-sending') {
        asked.write(sent.subarray(0, sent.length / 2), () => {
          asked.destroy();
          lost();
        });
        return;
      }
      asked.end(sent, () => hooks.passed?.('asked'));
    });
  };
}
