/** @jest-environment node */
import { createClient } from '@/network/client';
import { nodeRandom } from '@/storage/node';

import { createOnlineCheck, LONGEST_WAIT_MS } from './online-check';

const [ANNA, BINA] = [
  '5f0c9b52-8a6b-4f3e-9d0f-2f6f3f0a1b01',
  '5f0c9b52-8a6b-4f3e-9d0f-2f6f3f0a1b02',
];
const NUMBER = '0123456789';
const TALUK = '00000009-0000-4000-8000-000000000002';
const NO = { counted: false, checks_left: 39 };
const YES = {
  ...{ counted: true, checks_left: 39, date: '2027-02-27' },
  ...{ taluk_id: TALUK, taluk_name_kn: 'ದೂರ', taluk_name_en: 'Far' },
};
/** The page of a hotel's network comes in place of an answer. */
type Reply = { readonly status: number; readonly body: object } | 'none' | 'never' | 'page';
const good = (body: object): Reply => ({ status: 200, body });
const refused = (status: number, code: string): Reply => ({
  status,
  body: { error: { code, message: { kn: 'ಇಲ್ಲ', en: 'No' }, request_id: 'r1' } },
});

/** A phone whose server gives these answers, one after another. */
function phoneWith(...replies: Reply[]) {
  const asked: { url: string; key: string; by: string; body: Record<string, string> }[] = [];
  const phone = {
    now: new Date('2027-03-08T05:46:03Z'),
    memberId: ANNA as string | undefined,
    isOffline: false,
    stopDay: null as string | null,
    fault: null as 'reads' | 'writes' | null,
  };
  const server = createClient({
    ...{ baseUrl: 'https://api.test.example.org', appVersion: '0.1.0', appBuild: '7' },
    ...{ platform: 'android' as const, osVersion: '14', newKey: nodeRandom.uuid },
    credentials: {
      installId: () => 'install-1',
      accessToken: (member) => `token of ${member}`,
      renew: () => Promise.resolve(null),
    },
    fetch(url, init) {
      const headers = new Headers(init?.headers);
      asked.push({
        url: String(url),
        key: headers.get('Idempotency-Key') ?? '',
        by: headers.get('Authorization') ?? '',
        body: JSON.parse(String(init?.body)) as Record<string, string>,
      });
      const reply = replies.shift() ?? 'none';
      if (reply === 'none') return Promise.reject(new TypeError('Network request failed'));
      if (reply === 'never') return new Promise(() => undefined);
      const { status, body } = reply === 'page' ? { status: 200, body: null } : reply;
      const text = () => Promise.resolve(body === null ? '<html></html>' : JSON.stringify(body));
      return Promise.resolve({ status, text } as Response);
    },
  });
  const failing = (what: 'reads' | 'writes') =>
    phone.fault === what ? Promise.reject(new Error('The file is broken.')) : Promise.resolve();
  const ask = createOnlineCheck({
    server,
    isOffline: () => Promise.resolve(phone.isOffline),
    open: {
      records: () =>
        phone.memberId === undefined
          ? null
          : {
              memberId: phone.memberId,
              onlineStopDay: () => failing('reads').then(() => phone.stopDay),
              stopOnlineChecks: (day) => failing('writes').then(() => void (phone.stopDay = day)),
            },
    },
    clock: { now: () => phone.now },
    random: nodeRandom,
  });
  return { phone, asked, ask, replies };
}

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
});
afterEach(() => {
  expect(jest.getTimerCount()).toBe(0);
  jest.useRealTimers();
});

describe('the server is asked about a mobile number', () => {
  it('in the body of the request alone, as this member, and its yes has taluk and date', async () => {
    const { ask, asked } = phoneWith(good(YES));
    expect(await ask(NUMBER)).toEqual({
      ...{ mobile: NUMBER, counted: true, date: '2027-02-27', day: '2027-03-08' },
      taluk: { id: TALUK, names: { kn: 'ದೂರ', en: 'Far' } },
    });
    const [{ key, ...one } = { key: '' }] = asked;
    expect(asked).toHaveLength(1);
    expect(one).toEqual({
      url: 'https://api.test.example.org/v1/households/already-counted',
      by: `Bearer token of ${ANNA}`,
      body: { check_id: key, mobile: NUMBER },
    });
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('whose taluk it does not know by name', async () => {
    const { ask } = phoneWith(good({ ...YES, taluk_name_kn: null, taluk_name_en: null }));
    expect(await ask(NUMBER)).toMatchObject({ counted: true, taluk: { id: TALUK, names: null } });
  });

  it('that nobody has', async () => {
    const { ask } = phoneWith(good(NO));
    expect(await ask(NUMBER)).toEqual({
      ...{ mobile: NUMBER, counted: false, taluk: null, date: null, day: '2027-03-08' },
    });
  });

  it('with an ID for each question, and the same one until that is answered', async () => {
    const lost: readonly Reply[] = ['none', 'page', refused(503, 'try_later')];
    const { ask, asked, phone } = phoneWith(...lost, good(NO), good(NO));
    // Whether the question was counted is open, also where something else has answered.
    const said = [await ask(NUMBER), await ask(NUMBER), await ask(NUMBER)];
    expect(said).toEqual(lost.map(() => null));
    expect(await ask(NUMBER)).toMatchObject({ counted: false });
    // Another number, the same one after its answer, another member, another day, another number.
    await ask('0000000001');
    await ask('0000000001');
    phone.memberId = BINA;
    await ask('0000000001');
    phone.now = new Date('2027-03-08T18:30:00Z');
    await ask('0000000001');
    await ask('0000000002');
    const [first, second, third, fourth, ...others] = asked.map(({ key }) => key);
    expect([second, third, fourth]).toEqual([first, first, first]);
    expect(others).toHaveLength(5);
    expect(new Set([first, ...others]).size).toBe(6);
  });

  it('with another ID where it has refused the one before', async () => {
    const { ask, asked } = phoneWith(refused(403, 'forbidden'), good(NO));
    expect(await ask(NUMBER)).toBeNull();
    expect(await ask(NUMBER)).toMatchObject({ counted: false });
    const [first, second] = asked.map(({ key }) => key);
    expect(second).not.toBe(first);
  });
});

describe('nobody is told of it, and the form goes on, where', () => {
  it.each([
    ['the number is no number', refused(400, 'bad_number')],
    ['the ID was used for another one', refused(409, 'repeat_key_reused')],
    ['the server is busy', refused(503, 'try_later')],
    ['the member was signed out', refused(401, 'signed_out')],
    ['the member is paused', refused(403, 'access_paused')],
    ['the server cannot be reached', 'none' as const],
    ['something else answers', 'page' as const],
  ])('%s', async (_why, reply) => {
    const { ask, phone } = phoneWith(reply);
    const consoles = (['debug', 'info', 'log', 'warn', 'error'] as const).map((how) =>
      jest.spyOn(console, how).mockImplementation(() => undefined),
    );
    expect(await ask(NUMBER)).toBeNull();
    expect(phone.stopDay).toBeNull();
    for (const spy of consoles) {
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    }
  });

  it.each([
    ['nobody is signed in', { memberId: undefined }],
    ['the file of the member cannot be read', { fault: 'reads' as const }],
    ['the phone knows that it has no network', { isOffline: true }],
  ])('%s, and nothing is asked', async (_why, state) => {
    const { ask, asked, phone } = phoneWith(good(YES));
    Object.assign(phone, state);
    expect(await ask(NUMBER)).toBeNull();
    expect(asked).toEqual([]);
  });

  it('the server takes longer than three seconds, and what it says then is not used', async () => {
    const { ask, asked, phone, replies } = phoneWith('never');
    let said: unknown = 'nothing yet';
    const asking = ask(NUMBER).then((check) => (said = check));
    await jest.advanceTimersByTimeAsync(LONGEST_WAIT_MS - 1);
    expect([said, asked.length]).toEqual(['nothing yet', 1]);
    await jest.advanceTimersByTimeAsync(1);
    await asking;
    expect(said).toBeNull();
    expect(LONGEST_WAIT_MS).toBe(3000);
    expect(phone.stopDay).toBeNull();
    // The client gives up later by itself.
    await jest.advanceTimersByTimeAsync(60_000);
    replies.push(good(NO));
    expect(await ask(NUMBER)).toMatchObject({ counted: false });
    expect(asked[1]?.key).toBe(asked[0]?.key);
  });
});

describe('after the last question of a day', () => {
  it.each([
    ['is refused', refused(429, 'limit_reached'), null],
    ['is answered', good({ ...NO, checks_left: 0 }), expect.objectContaining({ counted: false })],
  ])('that %s the server is left alone until the next day in India', async (_how, reply, said) => {
    const { ask, asked, phone, replies } = phoneWith(reply);
    expect(await ask(NUMBER)).toEqual(said);
    expect(phone.stopDay).toBe('2027-03-08');
    phone.now = new Date('2027-03-08T18:29:59Z');
    expect(await ask('0000000001')).toBeNull();
    expect(asked).toHaveLength(1);
    phone.now = new Date('2027-03-08T18:30:00Z');
    replies.push(good(YES));
    expect(await ask('0000000001')).toMatchObject({ counted: true, day: '2027-03-09' });
    expect(asked).toHaveLength(2);
  });

  it('what was answered counts, also where the phone cannot note that it was the last', async () => {
    const { ask, phone } = phoneWith(good({ ...YES, checks_left: 0 }));
    phone.fault = 'writes';
    expect(await ask(NUMBER)).toMatchObject({ counted: true });
  });
});
