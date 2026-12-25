import { createClient, type Client } from '@/network/client';
import { ServerError } from '@/network/errors';
import { FakePhoneLock } from '@/services/app-lock/testing';
import { createAuth, type Auth } from '@/services/auth/auth';
import { createLocalStore } from '@/services/local-store/local-store';
import type { FakeForms } from '@/services/form-engine/definitions/testing';
import { FakeLocation } from '@/services/location/testing';
import type { FakeOwnEntries } from '@/services/own-entries/testing';
import type { FakePlaces } from '@/services/places/testing';
import type { FakeConfirming } from '@/services/step-up/testing';
import { gzip } from '@/services/sync/batching';
import type { FakeServer } from '@/services/sync/testing';
import { createFirstRun } from '@/storage/first-run';
import { nodeFiles, nodeRandom } from '@/storage/node';
import { PhoneFolder } from '@/storage/node/phone';
import type { Clock, KeyStore } from '@/storage/ports';

export type Sent = { route: string; repeatKey?: string; body: Record<string, unknown> };
export type Reply = object | Error;

export const refusal = (status: number, code: string) =>
  new ServerError(status, { code, message: { kn: 'ಇಲ್ಲ.', en: 'No.' } });

/** A phone: its key store and its files outlive the app, and an app can be installed again. */
export class Phone {
  readonly disk: PhoneFolder;
  readonly keys: Map<string, string>;
  /** The entries that the key store answers with an error, whatever is asked. */
  silent: RegExp | null = null;
  /** The entries for which it does not answer at all, until `answerAtLast`. */
  hanging: RegExp | null = null;
  readonly #late: (() => void)[] = [];
  /** Whether anybody has the app before them. The phone can start it in the background too. */
  isSeen = true;
  clock: Clock = { now: () => new Date() };
  readonly sent: Sent[] = [];
  replies: Reply[] = [];
  /** What is answered once the replies are at an end. Without it that is a fault of the test. */
  otherwise: ((route: string) => Reply) | null = null;
  /** What the households go to. Without one they find no network. */
  census: Pick<FakeServer, 'fetch'> | null = null;
  /**
   * What knows the form, and what the places. Without one there is no network for it. The app asks
   * them for something new when the census has said that there is some (`checkinsOf`).
   */
  readonly reference: { forms?: FakeForms; places?: FakePlaces } = {};
  /** What knows the member's own households. Without one there is no network for it. */
  entries: Pick<FakeOwnEntries, 'fetch'> | null = null;
  /** Its screen lock. It has one, and opens at once, unless a test says otherwise. */
  readonly ownLock = new FakePhoneLock();
  /** What its member may do, by the names of the server. S25 brings them to the app. */
  roles: readonly string[] = [];
  /** When it was started, by `performance.now()`: an hour before the first test. */
  startedAt = -60 * 60 * 1000;
  /** What asks for a proof that the phone was unlocked. Without it that finds no network. */
  confirming: Pick<FakeConfirming, 'fetch'> | null = null;
  /** What says where it is. The member was asked for it already, unless a test says otherwise. */
  readonly location = new FakeLocation();
  /** Of the app that was started last. */
  server = {} as Client;
  #ids = 0;

  constructor(disk = new PhoneFolder()) {
    this.disk = disk;
    this.keys = disk.keys;
  }

  /** Another phone, whose files and key store hold the same. */
  twin(): Phone {
    return new Phone(this.disk.twin());
  }

  /** What was asked meanwhile is answered now, in the order in which it was asked. */
  answerAtLast(): void {
    this.hanging = null;
    this.#late.splice(0).forEach((answer) => answer());
  }

  /** As the app sees it that is started now. */
  keyStore(): KeyStore {
    const store = this.disk.keyStore();
    const answering = <T>(name: string, ask: () => Promise<T>): Promise<T> => {
      if (this.silent?.test(name) === true) return Promise.reject(new Error('locked'));
      if (this.hanging?.test(name) !== true) return ask();
      return new Promise((answer, fail) => {
        this.#late.push(() => void ask().then(answer, fail));
      });
    };
    return {
      get: (name) => answering(name, () => store.get(name)),
      set: (name, value) => answering(name, () => store.set(name, value)),
    };
  }

  start() {
    const files = nodeFiles(this.disk.folder);
    files.prepare();
    /** Whoever has a fake server of its own is asked through the app's own client. */
    const client = createClient({
      ...{ baseUrl: 'https://census.example', appVersion: '0.1.0', appBuild: '1' },
      ...{ platform: 'ios', osVersion: '18', newKey: () => 'key' },
      credentials: {
        installId: () => auth.installId(),
        accessToken: (memberId) => auth.accessToken(memberId),
        renew: (refused) => auth.renew(refused),
        renewIfDue: (memberId) => auth.renewIfDue(memberId),
      },
      gzip,
      fetch: ((...request: Parameters<FakeServer['fetch']>) => {
        const address = String(request[0]);
        const list = /\/v1\/reference\/(\w+)/.exec(address)?.[1];
        const asked = address.includes('/step-up')
          ? this.confirming
          : address.includes('/v1/me/entries')
            ? this.entries
            : list === undefined
              ? this.census
              : this.reference[list as 'forms' | 'places'];
        return asked?.fetch(...request) ?? Promise.reject(new TypeError());
      }) as typeof fetch,
    });
    this.server = {
      send: (method, route, request) => {
        const isPlayed = /^\/v1\/(sync\/|reference\/|me\/entries$|me\/step-up|step-up\/)/.test(
          route,
        );
        if (isPlayed) {
          return client.send(method, route, request);
        }
        const { repeatKey, body } = request as { repeatKey?: string; body?: object };
        this.sent.push({ route, repeatKey, body: { ...body } });
        const reply = this.replies.shift() ?? this.otherwise?.(route);
        if (reply === undefined) throw new Error(`No reply to ${route}`);
        return reply instanceof Error ? Promise.reject(reply) : (Promise.resolve(reply) as never);
      },
    };
    const auth = createAuth({
      server: this.server,
      keys: this.keyStore(),
      firstRun: createFirstRun(files),
      newId: () => `id-${++this.#ids}`,
      now: () => this.clock.now().getTime(),
      language: () => 'kn',
      phone: { platform: 'ios', osVersion: '18', model: 'Synthetic One' },
    });
    return auth;
  }

  async open() {
    const auth = this.start();
    await auth.open();
    return auth;
  }

  /** The other half of the app's start: what opens the member's file. */
  startStore(auth: Auth) {
    return createLocalStore({
      ...this.disk.parts(),
      keys: this.keyStore(),
      clock: this.clock,
      random: nodeRandom,
      auth,
      app: { build: 1, version: '0.1.0' },
      isSeen: () => this.isSeen,
    });
  }
}

export const ANNA = '0912345678';
export const BELA = '0987654321';
export const sentCode = { resend_after_seconds: 30, expires_in_seconds: 300 };
export const signedIn = (member: string, more: object = {}) => ({
  member_id: member,
  name: 'Synthetika',
  device_id: `device-of-${member}`,
  device_code: 'K7FM',
  access_token: `cca_${member}`,
  access_expires_in: 3600,
  refresh_token: `ccr_${member}`,
  upload_credential: `ccu_${member}`,
  first_on_this_phone: true,
  server_time: '2026-12-22T10:00:00Z',
  ...more,
});
export const renewed = (at: number) => ({
  access_token: `cca_new_${at}`,
  access_expires_in: 3600,
  refresh_token: `ccr_new_${at}`,
  server_time: '2026-12-22T10:00:00Z',
});
