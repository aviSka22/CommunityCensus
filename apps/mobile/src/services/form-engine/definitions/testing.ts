import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { FormsPage } from './store';

/** For the tests of this folder and of those above it. */
type VersionSent = FormsPage['versions'][number];
type RuleSent = FormsPage['location_rules'][number];

const VERSION_1 = readFileSync(
  join(__dirname, '../../../../../../data/reference/forms/form-v0001.json'),
  'utf8',
);
/** A form that this build understands: version 1 under another number. */
export const formText = (versionNo: number): string =>
  versionNo === 1
    ? VERSION_1
    : VERSION_1.replace(
        '"version_no": 1,\n  "based_on": null',
        `"version_no": ${versionNo},\n  "based_on": ${versionNo - 1}`,
      );
export const sha256Of = (text: string) => createHash('sha256').update(text).digest('hex');

type Refusal = readonly [status: number, code: string];

/**
 * `GET /v1/reference/forms` as far as a phone can tell: each version, and the location rule of each
 * place, as it stands now, in the order of its last change. It begins with version 1 in use, and
 * with no rule until a test sets one.
 */
export class FakeForms {
  /** Whose each access token is. */
  readonly sessions = new Map<string, string>();
  /** Who tries out versions before they are published. */
  readonly testers = new Set<string>();
  /** Every question: for whom, and from which marker on. */
  readonly asked: { readonly member: string | undefined; readonly since: number }[] = [];
  pageSize = 5;
  /** What leaves in place of the page, now or later. What it throws is a lost connection. */
  reply: (page: FormsPage) => unknown = (page) => page;
  readonly #versions = new Map<number, VersionSent>();
  readonly #rules = new Map<string, RuleSent>();
  #changes = 0;

  constructor() {
    this.load(1);
    this.publish(1, '2026-12-01T00:00:00Z');
  }

  /** For the test group, until it is published. */
  load(versionNo: number, text = formText(versionNo)): void {
    this.#versions.set(versionNo, {
      ...{ version_no: versionNo, status: 'testing', starts_at: null },
      ...{ definition_text: text, definition_hash: sha256Of(text), change_seq: ++this.#changes },
    });
  }
  publish(versionNo: number, startsAt: string): void {
    this.#change(versionNo, { status: 'published', starts_at: startsAt });
  }
  withdraw(versionNo: number): void {
    this.#change(versionNo, { status: 'withdrawn' });
  }
  #change(versionNo: number, change: Partial<VersionSent>): void {
    const before = this.#versions.get(versionNo);
    if (before === undefined) throw new Error(`Version ${versionNo} is not loaded.`);
    this.#versions.set(versionNo, { ...before, ...change, change_seq: ++this.#changes });
  }
  /** Of a district, or of the state. */
  setRule(areaId: string, rule: RuleSent['rule']): void {
    this.#rules.set(areaId, { area_id: areaId, rule, change_seq: ++this.#changes });
  }
  /** A backup is put back: this one, from before some changes. */
  restored(): FakeForms {
    const server = new FakeForms();
    for (const [token, member] of this.sessions) server.sessions.set(token, member);
    return server;
  }

  /** What the server answers a member, or why it does not. */
  page(member: string, since: number): FormsPage | Refusal {
    if (since > this.#changes) return [400, 'bad_marker'];
    const isTester = this.testers.has(member);
    const versions = [...this.#versions.values()].filter(
      ({ status }) => isTester || status !== 'testing',
    );
    const rules = [...this.#rules.values()];
    // One order for both, so that no page passes a change that it does not carry.
    const changes = [...versions, ...rules]
      .map((one) => one.change_seq)
      .filter((seq) => seq > since)
      .sort((a, b) => a - b);
    const marker = changes.slice(0, this.pageSize).at(-1) ?? since;
    const onPage = <Sent extends { readonly change_seq: number }>(all: readonly Sent[]) =>
      all
        .filter(({ change_seq: seq }) => seq > since && seq <= marker)
        .sort((a, b) => a.change_seq - b.change_seq);
    return {
      marker,
      has_more: changes.length > this.pageSize,
      test_group: isTester,
      versions: onPage(versions),
      location_rules: onPage(rules),
    };
  }

  readonly fetch = async (url: unknown, init?: RequestInit): Promise<Response> => {
    const { pathname, searchParams } = new URL(String(url));
    if (pathname !== '/v1/reference/forms')
      throw new Error(`Not a question for forms: ${pathname}`);
    const token = new Headers(init?.headers).get('Authorization')?.replace('Bearer ', '');
    const member = this.sessions.get(token ?? '');
    const since = Number(searchParams.get('since') ?? 0);
    this.asked.push({ member, since });
    // Whoever asks without an end gets no answer any more: a test must be able to fail by it.
    if (this.asked.length > 100) throw new TypeError('Asked without an end.');
    const answer: FormsPage | Refusal =
      member === undefined ? [401, 'sign_in_required'] : this.page(member, since);
    if (!Array.isArray(answer)) return say(200, await this.reply(answer as FormsPage));
    const [status, code] = answer as Refusal;
    return say(status, { error: { code, message: { kn: 'ಇಲ್ಲ.', en: 'No.' } } });
  };
}

const say = (status: number, body: unknown) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });

/** The page that the server gives a member who asks from a marker on. */
export function pageOf(server: FakeForms, member: string, since: number): FormsPage {
  const page = server.page(member, since);
  if ('versions' in page) return page;
  throw new Error(`The server refuses: ${page.join(' ')}`);
}
