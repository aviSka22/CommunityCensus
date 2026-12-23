import { AppState } from 'react-native';

import { renewed, sentCode, signedIn } from '@/dev/phone';
import { TIME_LIMIT_MS } from '@/network/client';
import { NoSignIn } from '@/network/errors';
import { auth, server as client } from '@/services/auth';
import { localStore } from '@/services/local-store';
import { ANNA, BINA, saveAny } from '@/services/record-store/testing';
import type { SenderParts } from '@/services/sync/sender';
import type { FakeServer } from '@/services/sync/testing';

import { lastRun, sending } from './index';

/**
 * The app's own sender, store and sign-in, put together as a phone has them. Every other test has
 * its own in their place, so only this one sees what these modules hand to each other.
 */
jest.mock('@/services/sync/sender', () => {
  const real =
    jest.requireActual<typeof import('@/services/sync/sender')>('@/services/sync/sender');
  const given: SenderParts[] = [];
  const createSender = (parts: SenderParts) => {
    given.push(parts);
    return real.createSender(parts);
  };
  return { ...real, createSender, given };
});
const [parts] = jest.requireMock<{ given: SenderParts[] }>('@/services/sync/sender').given;

jest.mock('expo-constants', () => {
  const { FakeServer: Server } =
    jest.requireActual<typeof import('@/services/sync/testing')>('@/services/sync/testing');
  const census = new Server();
  const receiptKeys = [...census.keys].map(([key_id, bytes]) => ({
    key_id,
    public_key: Buffer.from(bytes).toString('base64'),
  }));
  const extra = { variant: 'preview', apiBaseUrl: 'https://census.example', receiptKeys };
  return { __esModule: true, default: { expoConfig: { extra } }, census };
});
const { census } = jest.requireMock<{ census: FakeServer }>('expo-constants');

jest.mock('@/storage/expo', () => {
  const { PhoneFolder } =
    jest.requireActual<typeof import('@/storage/node/phone')>('@/storage/node/phone');
  const { nodeRandom } = jest.requireActual<typeof import('@/storage/node')>('@/storage/node');
  const { createFirstRun } =
    jest.requireActual<typeof import('@/storage/first-run')>('@/storage/first-run');
  const phone = new PhoneFolder();
  const { files, storage, sha256 } = phone.parts();
  return {
    expoFiles: files,
    expoStorage: storage,
    expoSha256: sha256,
    expoRandom: nodeRandom,
    expoClock: { now: () => new Date() },
    firstRun: createFirstRun(files),
    phoneKeys: {
      get: (name: string) => Promise.resolve(phone.keys.get(name) ?? null),
      set: (name: string, value: string) => Promise.resolve(void phone.keys.set(name, value)),
    },
  };
});
let mockIds = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `id-${++mockIds}` }));

let toFront = (_state: string): void => undefined;
const turns = async () => {
  for (let turn = 0; turn < 60; turn += 1) await new Promise((next) => setImmediate(next));
};
const asked = () => census.requests.map(({ on }) => on);
const records = () => {
  const open = localStore.records();
  if (open === null) throw new Error('No store is open.');
  return open;
};

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
/** What the server says to a sign-in or a renewal, or how its answer comes to nothing. */
let replies: (object | Fetch)[] = [];
async function signIn(member: string, mobile: string) {
  replies = [sentCode, signedIn(member, { device_id: member })];
  await auth.requestCode(mobile);
  await auth.verifyCode('123456');
  census.sessions.set(`cca_${member}`, member);
  census.credentials.set(`ccu_${member}`, member);
}

async function answerTo(...request: Parameters<Fetch>): Promise<Response> {
  const reply = replies.shift();
  if (typeof reply === 'function') return reply(...request);
  return new Response(JSON.stringify(reply), { status: 200 });
}

beforeAll(async () => {
  globalThis.fetch = ((url: string, init?: RequestInit) =>
    url.endsWith('/v1/sync/batch') ? census.fetch(url, init) : answerTo(url, init)) as typeof fetch;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_what, listener) => {
    toFront = listener as typeof toFront;
    return { remove: () => undefined } as ReturnType<typeof AppState.addEventListener>;
  });
  // In the order of the app: nobody is signed in yet when the sending is started.
  sending.start();
  await localStore.check();
  await signIn(ANNA, '0912345678');
  await turns();
});

it('a household that is saved goes to the server, and the receipt of the build’s own keys counts', async () => {
  await saveAny(records());
  await turns();
  expect(asked()).toEqual([`cca_${ANNA}`]);
  expect(census.stored.size).toBe(1);
  expect(await records().countWaiting()).toBe(0);
});

it('a receipt counts that the server signed with its spare key', async () => {
  census.signsWith = census.spare;
  await saveAny(records());
  await turns();
  census.signsWith = census.current;
  expect(census.stored.size).toBe(2);
  expect(await records().countWaiting()).toBe(0);
});

it('the app that comes to the front sends, and one that goes to the back does not', async () => {
  census.arriving = () => Promise.reject(new TypeError());
  await saveAny(records());
  await turns();
  census.arriving = () => undefined;
  const before = asked().length;
  for (const state of ['background', 'inactive']) toFront(state);
  await turns();
  expect(asked()).toHaveLength(before);
  toFront('active');
  await turns();
  expect(asked()).toHaveLength(before + 1);
  expect(await records().countWaiting()).toBe(0);
});

it('the phone has the credential of its member at hand when their session is over', async () => {
  census.refused.set(ANNA, [403, 'phone_replaced']);
  await saveAny(records());
  await turns();
  expect(asked().slice(-2)).toEqual([`cca_${ANNA}`, `ccu_${ANNA}`]);
  expect(await records().countByState()).toMatchObject({ saved: 0, held: 1 });
  census.refused.clear();
});

it('what the newest run did can be asked, whoever started it', async () => {
  await saveAny(records());
  await turns();
  expect(lastRun()).toMatchObject({ memberId: ANNA, ending: 'all_sent', received: 1, held: 0 });
});

it('an access token that has run out is changed for a new one, and nobody has to sign in again', async () => {
  census.sessions.delete(`cca_${ANNA}`);
  census.sessions.set('cca_new_1', ANNA);
  replies = [renewed(1)];
  await saveAny(records());
  await turns();
  expect(asked().slice(-2)).toEqual([`cca_${ANNA}`, 'cca_new_1']);
  expect(await records().countByState()).toMatchObject({ saved: 0, held: 1 });
});

describe('a renewal of the session', () => {
  beforeEach(() => jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] }));
  afterEach(() => jest.useRealTimers());

  const lost: Fetch = () => Promise.reject(new TypeError());
  /** The server has made new tokens, and the phone has stopped waiting for them. */
  const late: Fetch = (_url, init) =>
    new Promise((_answer, stopped) => {
      init?.signal?.addEventListener('abort', () => stopped(new Error('aborted')));
    });

  it.each([
    ['was lost', lost, 2],
    ['came too late', late, 3],
  ])('whose answer %s signs nobody out, and the next run sends', async (_how, noAnswer, next) => {
    census.sessions.clear();
    const used: unknown[] = [];
    const noting =
      (answer: Fetch): Fetch =>
      (url, init) => {
        used.push(JSON.parse(String(init?.body)));
        return answer(url, init);
      };
    replies = [noting(noAnswer)];
    await saveAny(records());
    await turns();
    jest.advanceTimersByTime(TIME_LIMIT_MS);
    await turns();
    expect(lastRun()).toMatchObject({ memberId: ANNA, ending: 'failed', received: 0 });
    expect(auth.state().memberId).toBe(ANNA);
    expect(await auth.holdings()).toMatchObject({ session: true });
    expect(await records().countWaiting()).toBe(1);

    census.sessions.set(`cca_new_${next}`, ANNA);
    replies = [noting(() => Promise.resolve(new Response(JSON.stringify(renewed(next)))))];
    toFront('active');
    await turns();
    expect(await records().countWaiting()).toBe(0);
    expect(lastRun()).toMatchObject({ ending: 'all_sent', received: 1 });
    // The server lets the old one work until a new one is used.
    expect(used).toEqual(Array(2).fill({ refresh_token: `ccr_new_${next - 1}` }));
  });
});

it('whoever signs in next gives neither their households nor their session to the one before', async () => {
  await signIn(BINA, '0987654321');
  await turns();
  expect(records().memberId).toBe(BINA);
  expect(parts?.recordsOf(BINA)).toBe(records());
  expect(parts?.recordsOf(ANNA)).toBeNull();
  const before = asked().length;
  await expect(
    client.send('post', '/v1/sync/batch', {
      as: { member: ANNA },
      body: { items: [] },
      status: 200,
    }),
  ).rejects.toBeInstanceOf(NoSignIn);
  expect(asked()).toHaveLength(before);
  await saveAny(records());
  await turns();
  expect(asked().slice(before)).toEqual([`cca_${BINA}`]);
});
