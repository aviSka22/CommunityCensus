import type { RecordContent } from '@/services/record-store/types';
import type { FakeServer } from '@/services/sync/testing';

import type { OwnEntry } from './own-entries';

/** One household as the server's register has it. */
export interface Registered {
  readonly record_id: string;
  readonly reference: string | null;
  readonly village_id: string | null;
  /** The phone's time of the first Save. Null where the household could not be read. */
  readonly collected_at: string | null;
  readonly status: OwnEntry['status'];
  /** When it came in, for one that has no time of its own. */
  readonly received_at?: string;
}

const TIME = '2027-03-08T06:12:49.120000Z';
const dayInIndia = (time: string) =>
  new Date(Date.parse(time) + 330 * 60_000).toISOString().slice(0, 10);
const placeOf = ({ collected_at, received_at = TIME, record_id }: Registered) =>
  `${collected_at ?? received_at}_${record_id}`;

/**
 * `GET /v1/me/entries` as the server answers it, for the tests of this service and of those above
 * it: of whoever asks, the newest first, page by page. It knows the households that a played server
 * has stored, and those that a test adds: they came from another phone.
 */
export class FakeOwnEntries {
  /** By member. */
  readonly added = new Map<string, readonly Registered[]>();
  readonly asked: {
    readonly member: string;
    readonly limit: number;
    readonly cursor: string | null;
  }[] = [];
  /** What every question is refused with. */
  refused: readonly [status: number, code: string] | null = null;
  /** Before it answers. What it throws is a lost connection. */
  arriving: () => void | Promise<void> = () => undefined;
  readonly #census: Pick<FakeServer, 'sessions' | 'stored'>;

  constructor(census: Pick<FakeServer, 'sessions' | 'stored'>) {
    this.#census = census;
  }

  #of(member: string): readonly Registered[] {
    const stored = [...this.#census.stored.values()].flatMap(({ bytes, holdReason }) => {
      const said = JSON.parse(new TextDecoder().decode(bytes)) as RecordContent;
      if (said.member_id !== member) return [];
      const status = holdReason === undefined ? ('active' as const) : ('held' as const);
      return [
        {
          ...{ record_id: said.record_id, reference: said.reference, status },
          ...{ village_id: said.place.village_id, collected_at: said.saved_at },
        },
      ];
    });
    const all = [...stored, ...(this.added.get(member) ?? [])];
    return all.sort((one, other) => (placeOf(one) < placeOf(other) ? 1 : -1));
  }

  readonly fetch = async (url: unknown, init?: RequestInit): Promise<Response> => {
    const token = new Headers(init?.headers).get('Authorization')?.replace('Bearer ', '') ?? '';
    const member = this.#census.sessions.get(token);
    const query = new URL(String(url)).searchParams;
    const [limit, cursor] = [Number(query.get('limit') ?? 50), query.get('cursor')];
    await this.arriving();
    const refusal = member === undefined ? ([401, 'sign_in_required'] as const) : this.refused;
    if (member === undefined || refusal !== null) {
      const [status, code] = refusal ?? [401, 'sign_in_required'];
      const message = { kn: 'ಇಲ್ಲ.', en: 'No.' };
      return new Response(JSON.stringify({ error: { code, message } }), { status });
    }
    this.asked.push({ member, limit, cursor });
    const all = this.#of(member);
    const behind = all.filter((one) => cursor === null || placeOf(one) < cursor);
    const page = behind.slice(0, limit);
    const last = page.at(-1);
    return new Response(
      JSON.stringify({
        items: page.map(({ record_id, reference, village_id, collected_at, status }) => ({
          ...{ record_id, reference, village_id, status },
          collected_on: collected_at === null ? null : dayInIndia(collected_at),
        })),
        next_cursor: behind.length > limit && last !== undefined ? placeOf(last) : null,
        total: all.length,
        server_time: TIME,
      }),
      { status: 200 },
    );
  };
}
