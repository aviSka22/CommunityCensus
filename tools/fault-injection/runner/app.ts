/**
 * The app without a screen, put together as it puts itself together (`src/services/sending`): the
 * sign-in, the members' files, the engine with its check-in, and what starts it. It asks the real
 * server.
 */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createClient, type Client } from '@/network/client';
import { createAuth, type Auth } from '@/services/auth/auth';
import { usableVersion } from '@/services/form-engine/understand';
import { createLocalStore } from '@/services/local-store/local-store';
import { createFormsFetch } from '@/services/reference/forms';
import { gzip } from '@/services/sync/batching';
import { createCheckin } from '@/services/sync/checkin';
import type { PhoneFacts } from '@/services/sync/checkin-report';
import { createEngine, type AfterBatches } from '@/services/sync/engine';
import { trustedKeys } from '@/services/sync/keys';
import { either } from '@/services/sync/one-run';
import { createReferenceRun } from '@/services/sync/reference-run';
import type { EngineClock } from '@/services/sync/scheduler';
import { createTransport } from '@/services/sync/transport';
import { createTriggers } from '@/services/sync/triggers';
import { nodeRandom } from '@/storage/node';
import type { PhoneFolder } from '@/storage/node/phone';
import type { Connection, Storage } from '@/storage/ports';

import type { PhoneEntry } from './register';
import { STACK, type ReceiptKey } from './stack';

const PACKAGE = join(import.meta.dirname, '../../../apps/mobile/package.json');
const { version } = JSON.parse(readFileSync(PACKAGE, 'utf8')) as { version: string };
/** This app, as it names itself in every record and to the server. */
export const APP = { build: 1, version };
const SYSTEM = { platform: 'android', osVersion: '14' } as const;

export interface AppParts {
  readonly folder: PhoneFolder;
  readonly clock: EngineClock;
  readonly fetch: typeof globalThis.fetch;
  readonly build: typeof APP;
  /** Whose receipts it believes. */
  readonly trusts: readonly ReceiptKey[];
  /** Whether somebody has it before them. */
  readonly isSeen: () => boolean;
  /** From 0 to 1, for the random part of each wait. */
  readonly chance: () => number;
  /** In the place of the app's own check-in, for a test of when one comes. */
  readonly afterBatches: AfterBatches | undefined;
}

/** What a check-in says of the phone. */
const factsOf = ({ version, build }: typeof APP): PhoneFacts => ({
  ...{ app_version: version, app_build: build, platform: SYSTEM.platform },
  ...{ os_version: SYSTEM.osVersion, model: 'Synthetic One', cipher_version: '4.6.1' },
  ...{ rooted: false, free_space_mb: 2048 },
});

/** What the server answers to a sign-in that the register has entered. */
const answerTo = (entry: PhoneEntry) => ({
  member_id: entry.member_id,
  name: 'Synthetika Udaharane',
  device_id: entry.device_id,
  device_code: entry.device_code,
  access_token: entry.access_token,
  access_expires_in: entry.access_expires_in,
  refresh_token: entry.refresh_token,
  upload_credential: entry.upload_credential,
  first_on_this_phone: entry.upload_credential !== null,
  server_time: entry.server_time,
});

/** The files that the app has open. When it has ended, the system closes them. */
function followed(storage: Storage) {
  const open = new Set<Connection>();
  const following: Storage = {
    async open(name) {
      const one = await storage.open(name);
      open.add(one);
      return {
        ...one,
        close() {
          open.delete(one);
          return one.close();
        },
      };
    },
  };
  const closeAll = () => Promise.allSettled([...open].map((one) => one.close()));
  return { following, closeAll };
}

export function openApp(parts: AppParts) {
  const { folder, clock, build, isSeen, chance, afterBatches } = parts;
  /** The system has ended it. It asks nothing more, and hears of no answer. */
  const life = new AbortController();
  const never = new Promise<never>(() => undefined);
  const fetchWhileAlive: typeof globalThis.fetch = async (url, init = {}) => {
    if (life.signal.aborted) return never;
    const signal = init.signal ? either(init.signal, life.signal) : life.signal;
    try {
      const response = await parts.fetch(url, { ...init, signal });
      return life.signal.aborted ? await never : response;
    } catch (error) {
      if (life.signal.aborted) return never;
      throw error;
    }
  };

  /** Who signs in now, where the register has entered them. */
  let entry: PhoneEntry | null = null;
  // The two need each other: a refused token is renewed through the same client.
  const server: Client = {
    send: async (method, route, request) => {
      if (entry !== null && route === '/v1/signin/otp/request') {
        return { resend_after_seconds: 30, expires_in_seconds: 300 } as never;
      }
      if (entry !== null && route === '/v1/signin/otp/verify') return answerTo(entry) as never;
      return client.send(method, route, request);
    },
  };
  const auth: Auth = createAuth({
    server,
    keys: folder.keyStore(),
    firstRun: { isMarked: () => true, mark: () => undefined },
    newId: randomUUID,
    now: () => clock.now().getTime(),
    language: () => 'kn',
    phone: { ...SYSTEM, model: 'Synthetic One' },
  });
  const client = createClient({
    ...SYSTEM,
    baseUrl: STACK.url,
    appVersion: build.version,
    appBuild: String(build.build),
    credentials: auth,
    newKey: randomUUID,
    fetch: fetchWhileAlive,
    gzip,
  });

  const { storage, ...files } = folder.parts();
  const { following, closeAll } = followed(storage);
  const local = createLocalStore({
    ...{ ...files, storage: following, keys: folder.keyStore() },
    ...{ clock, random: nodeRandom, auth, app: build, isSeen },
  });
  const transport = createTransport({ server: client, credentialOf: auth.uploadCredential });
  const keys = trustedKeys(parts.trusts);
  const reference = createReferenceRun({
    forms: () => local.forms(),
    formInUse: () => usableVersion(local.forms(), clock.now()).versionNo,
    // This phone has no list of places, so it asks for none.
    places: () => Promise.resolve(null),
    fetchForms: () => createFormsFetch({ server: client, open: local })(),
    fetchPlaces: () => Promise.resolve(),
  });
  const checkin = createCheckin({
    ...{ transport, keys, open: local, reference, newId: randomUUID },
    ...{ now: () => clock.now(), facts: () => Promise.resolve(factsOf(build)) },
  });
  const engine = createEngine({
    ...{ open: local, transport, keys, clock, chance, serverTime: auth.serverTime },
    afterBatches: afterBatches ?? checkin,
  });
  const fronts = new Set<(isInFront: boolean) => void>();
  const networks = new Set<() => void>();
  const listen =
    <Listener>(to: Set<Listener>) =>
    (listener: Listener) => {
      to.add(listener);
      return () => void to.delete(listener);
    };
  const triggers = createTriggers({
    ...{ engine, open: local, onNetwork: listen(networks) },
    front: { isInFront: isSeen, onChange: listen(fronts) },
  });

  return {
    ...{ auth, local, transport, engine, triggers },
    /** Somebody signs in whom the register has entered on this phone: no code by SMS is needed. */
    async signIn(as: PhoneEntry): Promise<void> {
      entry = as;
      try {
        await auth.requestCode(as.mobile);
        await auth.verifyCode('000000');
      } finally {
        entry = null;
      }
    },
    /** What the phone tells the app. */
    comesToFront: (isInFront: boolean) => fronts.forEach((listener) => listener(isInFront)),
    networkChanges: () => networks.forEach((listener) => listener()),
    /** When all of its files are closed. */
    async end(): Promise<void> {
      life.abort();
      await closeAll();
    },
  };
}

export type App = ReturnType<typeof openApp>;
