import { ANNA as ANNAS_NUMBER, BELA as BINAS_NUMBER, Phone, sentCode, signedIn } from '@/dev/phone';
import { ANNA, BINA, openStoreOn, rowsIn, saveAny } from '@/services/record-store/testing';
import type { RecordStore } from '@/services/record-store/store';
import type { CheckinParts } from '@/services/sync/checkin';
import { createEngine, type AfterBatches } from '@/services/sync/engine';
import type { SyncEvent } from '@/services/sync/events';
import { FakeServer, TestClock } from '@/services/sync/testing';
import { createTransport, type Transport } from '@/services/sync/transport';
import { createTriggers } from '@/services/sync/triggers';

export interface SendingParts {
  readonly phone: Phone;
  readonly server: FakeServer;
  readonly clock: TestClock;
  /** A check-in in the place of the app's own, or how that is made of the parts of this app. */
  readonly afterBatches?: AfterBatches;
  readonly checkin?: (
    parts: Pick<CheckinParts, 'transport' | 'keys' | 'open' | 'now'>,
  ) => AfterBatches;
  /** The random part of each wait. None is added where nothing is given. */
  readonly chance?: () => number;
  /** Stands between the engine and the server. */
  readonly through?: (send: Transport['send']) => Transport['send'];
}

/** What each of them signs in with. */
export const NUMBERS: Readonly<Record<string, string>> = {
  [ANNA]: ANNAS_NUMBER,
  [BINA]: BINAS_NUMBER,
};
const HALF_A_DAY = 12 * 60 * 60;

const turn = () => new Promise((resolve) => setImmediate(resolve));

/**
 * The app on a test phone, as far as it sends: the sign-in, the members' files, the engine and what
 * starts it, put together as `services/sending` does it, on a clock that a test moves. It gives the
 * app once its first run is over.
 */
export async function openSendingApp(parts: SendingParts) {
  const { phone, server, clock, checkin, chance = () => 0 } = parts;
  const { through = (send: Transport['send']) => send } = parts;
  phone.census = server;
  phone.clock = clock;
  const auth = phone.start();
  const store = phone.startStore(auth);
  let hasEnded = false;
  const credentialOf = auth.uploadCredential;
  const toServer = createTransport({ server: phone.server, credentialOf });
  /** An app that has ended asks nothing any more, and no answer reaches it. */
  const untilTheEnd =
    <Asked extends readonly unknown[]>(ask: (...request: Asked) => Promise<unknown>) =>
    async (...request: Asked): Promise<unknown> => {
      const never = new Promise<never>(() => undefined);
      if (hasEnded) return never;
      try {
        const reply = await ask(...request);
        return hasEnded ? await never : reply;
      } catch (error) {
        if (hasEnded) return never;
        throw error;
      }
    };
  const transport: Transport = {
    send: untilTheEnd(through(toServer.send)),
    checkIn: untilTheEnd(toServer.checkIn),
  };
  const {
    afterBatches = checkin?.({ transport, keys: server.keys, open: store, now: clock.now }),
  } = parts;
  const engine = createEngine({
    ...{ open: store, transport, keys: server.keys },
    ...{ clock, chance, serverTime: auth.serverTime },
    ...(afterBatches && { afterBatches }),
  });
  const front = new Set<(isInFront: boolean) => void>();
  const network = new Set<() => void>();
  /** Between two Saves of a test that wants many. The last of them starts the run for all. */
  let isBetweenSaves = false;
  const triggers = createTriggers({
    engine: {
      ...engine,
      run: (trigger, budget) =>
        isBetweenSaves ? Promise.resolve(null) : engine.run(trigger, budget),
    },
    open: store,
    front: {
      isInFront: () => phone.isSeen,
      onChange(listener) {
        front.add(listener);
        return () => void front.delete(listener);
      },
    },
    onNetwork(listener) {
      network.add(listener);
      return () => void network.delete(listener);
    },
  });
  const events: SyncEvent[] = [];
  engine.subscribe((event) => {
    if (event !== null) events.push(event);
  });

  /** Until no run is under way, and nothing that was started stands before one. */
  async function quiet(): Promise<void> {
    for (let turns = 0; turns < 50; turns += 1) {
      await turn();
      if (engine.status().isRunning) turns = 0;
    }
  }
  function records(): RecordStore {
    const open = store.records();
    if (open === null) throw new Error(`The gate says ${store.state().protection}.`);
    return open;
  }
  function bring(isInFront: boolean): void {
    phone.isSeen = isInFront;
    front.forEach((listener) => listener(isInFront));
  }

  /** The server knows the new session. */
  async function signIn(member: string, more: object = {}): Promise<void> {
    const given = { device_id: member, access_expires_in: HALF_A_DAY, ...more };
    const { access_token, upload_credential } = signedIn(member, given);
    phone.replies = [sentCode, signedIn(member, given)];
    server.sessions.set(access_token, member);
    if (upload_credential !== null) server.credentials.set(upload_credential, member);
    await auth.requestCode(NUMBERS[member] ?? ANNAS_NUMBER);
    await auth.verifyCode('123456');
  }

  const stop = triggers.start();
  await store.check();
  await quiet();
  return {
    ...{ auth, store, engine, triggers, events, quiet, records },
    /** Without waiting for the run that it starts. */
    start: {
      front: () => bring(true),
      leave: () => bring(false),
      network: () => network.forEach((listener) => listener()),
      signIn,
    },
    /** The app is left. */
    leave: async () => {
      bring(false);
      await quiet();
    },
    toFront: async () => {
      bring(true);
      await quiet();
    },
    findNetwork: async () => {
      network.forEach((listener) => listener());
      await quiet();
    },
    /** So long goes by, with every run that starts by itself in it. */
    pass: (milliseconds: number) => clock.pass(milliseconds, quiet),
    /** So many are saved, and one run comes for all of them. */
    save: async (count: number) => {
      const ids: string[] = [];
      for (let left = count; left > 0; left -= 1) {
        isBetweenSaves = left > 1;
        ids.push((await saveAny(records())).recordId);
      }
      await quiet();
      return ids;
    },
    signIn: async (member: string, more: object = {}) => {
      await signIn(member, more);
      await quiet();
    },
    /** The system ends the app, here and now. It throws `Killed`, like the steps that follow. */
    end: (): never => {
      hasEnded = true;
      stop();
      clock.forget();
      return phone.disk.kill();
    },
  };
}

export type SendingApp = Awaited<ReturnType<typeof openSendingApp>>;

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;

/** Anna is signed in on a phone of her own, and nothing waits. */
export async function appOfAnna(more: Partial<SendingParts> = {}) {
  const parts = { phone: new Phone(), server: new FakeServer(), clock: new TestClock(), ...more };
  const app = await openSendingApp(parts);
  await app.signIn(ANNA);
  app.events.length = 0;
  return { ...parts, app };
}

/** No request comes through to the server from here on, until what this gives is called. */
export function cut(server: FakeServer): () => void {
  server.arriving = () => Promise.reject(new TypeError());
  return () => void (server.arriving = () => undefined);
}

/** So many households of hers wait: they were saved where there was no network, and now there is. */
export async function appWith(count: number, more: Partial<SendingParts> = {}) {
  const parts = await appOfAnna(more);
  const connect = cut(parts.server);
  const ids = await parts.app.save(count);
  connect();
  parts.server.requests.length = 0;
  parts.app.events.length = 0;
  return { ...parts, ids };
}

/** What stands in the file of a member, as the next start of the app finds it. */
export async function rowsFor(phone: Phone, table: string, memberId = ANNA) {
  const { member } = await openStoreOn(phone.disk.twin(), memberId);
  return rowsIn(member, table);
}
/** The households of each request, and on what each of them came. */
export const sizes = ({ requests }: FakeServer) => requests.map(({ items }) => items.length);
export const on = ({ requests }: FakeServer) => requests.map((request) => request.on);

/** A check-in that only writes down that it was asked for. */
export function checkins(log: string[] = []) {
  const afterBatches: AfterBatches = ({ moment }) => {
    log.push(moment);
    return Promise.resolve();
  };
  return { log, afterBatches };
}
