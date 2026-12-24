import { createClient, type Client } from '@/network/client';
import { ServerError } from '@/network/errors';
import { createAuth, type Auth } from '@/services/auth/auth';
import { createLocalStore } from '@/services/local-store/local-store';
import type { FakeForms } from '@/services/form-engine/definitions/testing';
import { FakeLocation } from '@/services/location/testing';
import type { FakePlaces } from '@/services/places/testing';
import type { FakeServer } from '@/services/sync/testing';
import { createFirstRun } from '@/storage/first-run';
import { nodeFiles, nodeRandom } from '@/storage/node';
import { PhoneFolder } from '@/storage/node/phone';
import type { KeyStore } from '@/storage/ports';

export type Sent = { route: string; repeatKey?: string; body: Record<string, unknown> };
export type Reply = object | Error;

export const refusal = (status: number, code: string) =>
  new ServerError(status, { code, message: { kn: 'ಇಲ್ಲ.', en: 'No.' } });

/** A phone: its key store and its files outlive the app, and an app can be installed again. */
export class Phone {
  readonly disk = new PhoneFolder();
  readonly keys = this.disk.keys;
  /** The entries that the key store answers with an error, whatever is asked. */
  silent: RegExp | null = null;
  readonly sent: Sent[] = [];
  replies: Reply[] = [];
  /** What the households go to. Without one they find no network. */
  census: Pick<FakeServer, 'fetch'> | null = null;
  /** What knows the form, and what the places. Without one there is no network for it. */
  readonly reference: { forms?: Pick<FakeForms, 'fetch'>; places?: Pick<FakePlaces, 'fetch'> } = {};
  /** What says where it is. The member was asked for it already, unless a test says otherwise. */
  readonly location = new FakeLocation();
  /** Of the app that was started last. */
  server = {} as Client;
  #ids = 0;

  #keyStore(): KeyStore {
    const answering = <T>(name: string, value: () => T) =>
      this.silent?.test(name) === true
        ? Promise.reject(new Error('locked'))
        : Promise.resolve(value());
    return {
      get: (name) => answering(name, () => this.keys.get(name) ?? null),
      set: (name, value) => answering(name, () => void this.keys.set(name, value)),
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
      },
      fetch: ((...request: Parameters<FakeServer['fetch']>) => {
        const list = /\/v1\/reference\/(\w+)/.exec(String(request[0]))?.[1];
        const asked = list === undefined ? this.census : this.reference[list as 'forms' | 'places'];
        return asked?.fetch(...request) ?? Promise.reject(new TypeError());
      }) as typeof fetch,
    });
    this.server = {
      send: (method, route, request) => {
        if (route === '/v1/sync/batch' || route.startsWith('/v1/reference/')) {
          return client.send(method, route, request);
        }
        const { repeatKey, body } = request as { repeatKey?: string; body?: object };
        this.sent.push({ route, repeatKey, body: { ...body } });
        const reply = this.replies.shift();
        if (reply === undefined) throw new Error(`No reply to ${route}`);
        return reply instanceof Error ? Promise.reject(reply) : (Promise.resolve(reply) as never);
      },
    };
    const auth = createAuth({
      server: this.server,
      keys: this.#keyStore(),
      firstRun: createFirstRun(files),
      newId: () => `id-${++this.#ids}`,
      now: () => Date.now(),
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
      keys: this.#keyStore(),
      clock: { now: () => new Date() },
      random: nodeRandom,
      auth,
      app: { build: 1, version: '0.1.0' },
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
