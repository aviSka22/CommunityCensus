import type { Client } from '@/network/client';
import { NoSignIn } from '@/network/errors';
import type { components } from '@/network/generated/api-types';

export type SentRecord = components['schemas']['SentRecord'];

/** The member's own session, or the phone's upload credential, which then goes alone. */
export type Way = 'session' | 'credential';

/** What carries a batch to the server. The sender knows of nothing beyond it. */
export interface Transport {
  /**
   * Gives what came with a 200, unread: the sender believes none of it before it has looked. Every
   * other end is a `ServerError` or a `NoAnswer`, or `NoSignIn` where nothing was asked.
   */
  send(
    memberId: string,
    way: Way,
    items: readonly SentRecord[],
    /** Ends the request, which is then `stopped`. */
    signal?: AbortSignal,
  ): Promise<unknown>;
}

export interface TransportParts {
  readonly server: Client;
  /** Null where the phone holds none for this member. */
  readonly credentialOf: (memberId: string) => Promise<string | null>;
}

export function createTransport({ server, credentialOf }: TransportParts): Transport {
  async function askerFor(memberId: string, way: Way) {
    if (way === 'session') return { member: memberId };
    const uploadCredential = await credentialOf(memberId);
    if (uploadCredential === null) throw new NoSignIn();
    return { uploadCredential };
  }

  return {
    async send(memberId, way, items, signal) {
      const as = await askerFor(memberId, way);
      return server.send('post', '/v1/sync/batch', {
        ...{ as, status: 200, packed: true },
        body: { items: [...items] },
        ...(signal && { signal }),
      });
    },
  };
}
