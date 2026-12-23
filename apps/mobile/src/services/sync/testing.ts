import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';

import { ed25519 } from '@noble/curves/ed25519.js';

import { createClient } from '@/network/client';
import type { Receipt } from '@/services/record-store/types';

import { gzip } from './batching';
import { signedText } from './receipt-check';
import type { EngineClock } from './scheduler';
import { createTransport, type CheckinReport, type SentRecord, type Transport } from './transport';

/** For the tests of this service and of those above it. The keys are new at every start. */
const newPair = () => {
  const secret = ed25519.utils.randomSecretKey();
  const bytes = ed25519.getPublicKey(secret);
  return { secret, bytes, id: createHash('sha256').update(bytes).digest('hex').slice(0, 16) };
};

/** One answer of a batch, as S08 writes it: what is absent is left out. */
export interface AnswerSent {
  readonly record_id: string;
  readonly answer: string;
  readonly reason?: string;
  readonly retry_after_seconds?: number;
  readonly original_answer?: string;
  readonly hold_reason?: string;
  readonly receipt?: Receipt;
}

interface Stored {
  readonly bytes: Buffer;
  readonly rev: number;
  readonly holdReason: string | undefined;
  readonly receipt: Receipt;
}

/** One check-in, and whose it is. */
export interface CheckinAsked {
  readonly memberId: string;
  /** On the upload credential the server tells less. */
  readonly isOnSession: boolean;
  readonly report: CheckinReport;
}

export type Refusal = readonly [status: number, code: string, retryAfterSeconds?: number];
/** The signal says when the phone stops waiting. */
type Passage = (signal: AbortSignal) => Promise<void> | void;

const HOLD_REASONS: Readonly<Record<string, string>> = {
  member_switched_off: 'member_inactive',
  frozen: 'member_inactive',
  phone_replaced: 'not_bound_phone',
  phone_lost: 'not_bound_phone',
};

/**
 * The batch route of S08, as far as a phone can tell. It keeps each household once and signs for
 * it, whatever then becomes of the reply. A test spoils the rest through the fields that it can set.
 * To a check-in (S17) it says that nothing is new, until a test puts something else there.
 */
export class FakeServer {
  readonly current = newPair();
  readonly spare = newPair();
  readonly keys = new Map([this.current, this.spare].map(({ id, bytes }) => [id, bytes]));
  /** Whose each access token and each upload credential is. */
  readonly sessions = new Map<string, string>();
  readonly credentials = new Map<string, string>();
  /** What the session of a member is refused with. */
  readonly refused = new Map<string, Refusal>();

  /** By record ID. A row is never changed. */
  readonly stored = new Map<string, Stored>();
  /** Every request: on what it came, and for whom. */
  readonly requests: {
    readonly on: string;
    readonly items: readonly SentRecord[];
    readonly isPacked: boolean;
  }[] = [];
  /** The same of every check-in. */
  readonly checkins: { readonly on: string; readonly report: CheckinReport }[] = [];

  signsWith = this.current;
  epoch = 1;
  /** Before anything is stored, and after everything is. What one throws is a lost connection. */
  arriving: Passage = () => undefined;
  leaving: Passage = () => undefined;
  /** Answers in the server's place, and stores nothing. */
  instead: (item: SentRecord, at: number) => Partial<AnswerSent> | null = () => null;
  receipt: (receipt: Receipt) => Receipt = (receipt) => receipt;
  answer: (answer: AnswerSent) => object = (answer) => answer;
  /** What leaves in place of the reply. A text goes out as it is. */
  reply: (items: readonly object[]) => unknown = (items) => ({ server_time: TIME, items });
  status = 200;
  /** What it says to a check-in, or what it refuses it with. */
  checkIn: (asked: CheckinAsked) => object | Refusal = ({ report }) => ({
    ...{ server_time: TIME, ledger_epoch: this.epoch, report_counter: report.report_counter },
    ...{ events_ack: report.events.map(({ event_id }) => event_id), resend: [] },
  });

  readonly fetch = async (url: unknown, init?: RequestInit): Promise<Response> => {
    const headers = new Headers(init?.headers);
    const isPacked = headers.get('Content-Encoding') === 'gzip';
    const text = isPacked ? gunzipSync(init?.body as Uint8Array).toString() : String(init?.body);
    const token = headers.get('Authorization')?.replace('Bearer ', '');
    const credential = headers.get('X-Upload-Credential');
    const on = [token, credential].filter((one) => one !== undefined && one !== null).join(' and ');
    const report = String(url).endsWith('/v1/sync/checkin')
      ? (JSON.parse(text) as CheckinReport)
      : null;
    const { items = [] } = JSON.parse(text) as { items?: SentRecord[] };
    if (report === null) this.requests.push({ on, items, isPacked });
    else this.checkins.push({ on, report });
    const signal = init?.signal ?? new AbortController().signal;
    await this.arriving(signal);

    const bySession = this.sessions.get(token ?? '');
    const byCredential = this.credentials.get(credential ?? '');
    const refusal =
      bySession === undefined
        ? byCredential === undefined && ([401, 'sign_in_required'] as const)
        : this.refused.get(bySession);
    if (refusal) return this.#say(refusal[0], refused(refusal[1], refusal[2]));

    if (report !== null) {
      const memberId = bySession ?? byCredential ?? '';
      const said = this.checkIn({ memberId, isOnSession: bySession !== undefined, report });
      await this.leaving(signal);
      if (!Array.isArray(said)) return this.#say(200, said);
      const [status, code, retryAfterSeconds] = said as unknown as Refusal;
      return this.#say(status, refused(code, retryAfterSeconds));
    }

    const state = this.refused.get(byCredential ?? '')?.[1] ?? '';
    const holdReason =
      byCredential === undefined ? undefined : (HOLD_REASONS[state] ?? 'no_live_sign_in');
    const answers = items.map((item, at) => {
      const instead = this.instead(item, at);
      if (instead !== null) return { record_id: item.record_id, ...instead };
      return this.answer(this.#store(item, holdReason));
    });
    await this.leaving(signal);
    return this.#say(this.status, this.reply(answers));
  };

  #store(item: SentRecord, holdReason: string | undefined): AnswerSent {
    const { record_id } = item;
    const known = this.stored.get(record_id);
    if (known !== undefined) {
      return {
        record_id,
        answer: 'already_held',
        original_answer: known.holdReason === undefined ? 'received' : 'held',
        ...(known.holdReason && { hold_reason: known.holdReason }),
        receipt: this.#signed(known.receipt),
      };
    }
    const bytes = Buffer.from(item.payload, 'base64');
    if (createHash('sha256').update(bytes).digest('hex') !== item.payload_hash) {
      return { record_id, answer: 'try_later', reason: 'hash_mismatch' };
    }
    const receipt: Receipt = {
      record_id,
      rev: item.rev,
      payload_hash: item.payload_hash,
      ledger_no: 1001 + this.stored.size,
      ledger_epoch: this.epoch,
      server_time: TIME,
      key_id: '',
      signature: '',
    };
    this.stored.set(record_id, { bytes, rev: item.rev, holdReason, receipt });
    return {
      record_id,
      answer: holdReason === undefined ? 'received' : 'held',
      ...(holdReason && { reason: holdReason }),
      receipt: this.#signed(receipt),
    };
  }

  #signed(receipt: Receipt): Receipt {
    const unsigned = this.receipt({ ...receipt, key_id: this.signsWith.id });
    const text = new TextEncoder().encode(signedText(unsigned));
    const signature = Buffer.from(ed25519.sign(text, this.signsWith.secret)).toString('base64');
    return { ...unsigned, signature };
  }

  #say(status: number, body: unknown): Response {
    const text = typeof body === 'string' ? body : JSON.stringify(body);
    return new Response(status === 204 ? null : text, { status });
  }
}

const TIME = '2027-03-08T06:12:49.120000Z';
const refused = (code: string, retry_after_seconds?: number) => ({
  error: { code, message: { kn: 'ಇಲ್ಲ.', en: 'No.' }, retry_after_seconds },
});

/** The sign-ins of one phone, as S05 keeps them: one member at a time, and a credential of each. */
export class SignIns {
  current: string | null = null;
  readonly tokens = new Map<string, string>();
  readonly credentials = new Map<string, string>();
  /** Gives the token in place of a refused one. */
  renew: (refused: string) => Promise<string | null> = () => Promise.resolve(null);
  readonly #server: FakeServer;

  constructor(server: FakeServer) {
    this.#server = server;
  }

  signIn(memberId: string): void {
    this.current = memberId;
    this.tokens.set(memberId, `cca_${memberId}`);
    this.credentials.set(memberId, `ccu_${memberId}`);
    this.#server.sessions.set(`cca_${memberId}`, memberId);
    this.#server.credentials.set(`ccu_${memberId}`, memberId);
  }

  /** Through the app's own client. */
  transport(): Transport {
    const server = createClient({
      baseUrl: 'https://census.example',
      appVersion: '0.1.0',
      appBuild: '42',
      platform: 'android',
      osVersion: '14',
      credentials: {
        installId: () => 'install-1',
        accessToken: (memberId) =>
          memberId === this.current ? (this.tokens.get(memberId ?? '') ?? null) : null,
        renew: (refusedToken) => this.renew(refusedToken),
      },
      newKey: () => 'key-1',
      fetch: this.#server.fetch as typeof fetch,
      gzip,
    });
    return createTransport({
      server,
      credentialOf: (memberId) => Promise.resolve(this.credentials.get(memberId) ?? null),
    });
  }
}

interface Timer {
  readonly at: number;
  readonly act: () => void;
}

/** Time that goes by only when a test says so. */
export class TestClock implements EngineClock {
  #now = Date.parse('2027-03-08T06:00:00Z');
  #elapsed = 0;
  readonly #timers = new Set<Timer>();

  readonly now = () => new Date(this.#now);
  readonly elapsed = () => this.#elapsed;
  readonly after = (milliseconds: number, act: () => void) => {
    const timer = { at: this.#elapsed + milliseconds, act };
    this.#timers.add(timer);
    return () => void this.#timers.delete(timer);
  };

  /** The app has ended, and its timers with it. */
  forget(): void {
    this.#timers.clear();
  }

  /** Somebody sets the clock of the phone. No time goes by. */
  set(time: string | number): void {
    this.#now = new Date(time).getTime();
  }

  /** So long goes by. Each timer rings at its time, and what it starts comes to its end there. */
  async pass(milliseconds: number, settle: () => Promise<void>): Promise<void> {
    const until = this.#elapsed + milliseconds;
    for (;;) {
      const due = [...this.#timers].filter(({ at }) => at <= until);
      const next = due.sort((one, two) => one.at - two.at)[0];
      const to = Math.max(this.#elapsed, next?.at ?? until);
      this.#now += to - this.#elapsed;
      this.#elapsed = to;
      if (next === undefined) return;
      this.#timers.delete(next);
      next.act();
      await settle();
    }
  }
}
