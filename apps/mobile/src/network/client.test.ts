/** @jest-environment node */
import { createClient, TIME_LIMIT_MS, type Asker, type Credentials } from './client';
import { errorFrom, NoAnswer, NoSignIn, ServerError } from './errors';

type Reply = { status: number; body?: unknown; text?: string };

const MESSAGE = { kn: 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.', en: 'Try again.' };
const refusal = (status: number, code: string, more: object = {}): Reply => ({
  status,
  body: { error: { code, message: MESSAGE, request_id: 'r1', ...more } },
});

/** Answers each request with the next reply, and keeps what was asked. */
function setUp(
  replies: (Reply | Error)[],
  credentials: Partial<Credentials> = {},
  gzip?: (text: string) => Uint8Array,
) {
  const asked: { url: string; init: RequestInit; headers: Record<string, string> }[] = [];
  let keys = 0;
  const client = createClient({
    baseUrl: 'https://api.test.example.org',
    appVersion: '0.1.0',
    appBuild: '7',
    platform: 'android',
    osVersion: '14',
    credentials: {
      installId: () => 'install-1',
      accessToken: () => 'cca_first',
      renew: () => Promise.resolve('cca_second'),
      ...credentials,
    },
    newKey: () => `key-${++keys}`,
    ...(gzip && { gzip }),
    fetch: (url, init = {}) => {
      asked.push({ url: String(url), init, headers: init.headers as Record<string, string> });
      const reply = replies.shift();
      if (reply === undefined) throw new Error('One request too many.');
      if (reply instanceof Error) return Promise.reject(reply);
      const text = reply.text ?? (reply.body === undefined ? '' : JSON.stringify(reply.body));
      return Promise.resolve({
        status: reply.status,
        text: () => Promise.resolve(text),
      } as Response);
    },
  });
  return { client, asked };
}

const askForCode = { as: 'nobody', body: { mobile: '0912345678' } } as const;

describe('the network client', () => {
  it('says what the phone is, and nothing of the member', async () => {
    const { client, asked } = setUp([
      { status: 202, body: { resend_after_seconds: 30, expires_in_seconds: 300 } },
    ]);
    const sent = await client.send('post', '/v1/signin/otp/request', askForCode);
    expect(sent.resend_after_seconds).toBe(30);
    expect(asked[0]?.url).toBe('https://api.test.example.org/v1/signin/otp/request');
    expect(asked[0]?.init).toMatchObject({ method: 'POST', credentials: 'omit' });
    expect(asked[0]?.headers).toEqual({
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-App-Version': '0.1.0',
      'X-App-Build': '7',
      'X-Platform': 'android',
      'X-OS-Version': '14',
      'X-Install-Id': 'install-1',
      'Idempotency-Key': 'key-1',
    });
  });

  it('gives each write a new key, and a repeat the key it is told', async () => {
    const answer = { status: 202, body: { resend_after_seconds: 30, expires_in_seconds: 300 } };
    const { client, asked } = setUp([answer, answer, answer]);
    await client.send('post', '/v1/signin/otp/request', askForCode);
    await client.send('post', '/v1/signin/otp/request', askForCode);
    await client.send('post', '/v1/signin/otp/request', { ...askForCode, repeatKey: 'mine' });
    expect(asked.map(({ headers }) => headers['Idempotency-Key'])).toEqual([
      'key-1',
      'key-2',
      'mine',
    ]);
  });

  it('puts what a question is about into the address, and sends no key with it', async () => {
    const nothing = { marker: 7, has_more: false, test_group: false, versions: [] };
    const { client, asked } = setUp(
      Array.from({ length: 4 }, () => ({ status: 200, body: nothing })),
    );
    const ask = (query?: { since?: number; limit?: number | null }) =>
      client.send('get', '/v1/reference/forms', { as: 'member', query });
    await expect(ask({ since: 7, limit: 2 })).resolves.toEqual(nothing);
    await ask({ since: 0, limit: null });
    await ask({});
    await ask();
    const route = 'https://api.test.example.org/v1/reference/forms';
    expect(asked.map(({ url }) => url)).toEqual([
      `${route}?since=7&limit=2`,
      `${route}?since=0`,
      route,
      route,
    ]);
    for (const { init, headers } of asked) {
      expect(init).toMatchObject({ method: 'GET' });
      expect(init).not.toHaveProperty('body');
      expect(headers).not.toHaveProperty('Idempotency-Key');
      expect(headers).not.toHaveProperty('Content-Type');
      expect(headers).toMatchObject({ Authorization: 'Bearer cca_first' });
    }
  });

  describe('a request that has to be vouched for', () => {
    const PROBE = '/v1/step-up/probe';
    const body = { who: 'ಸಂಚಾಲಕರು', count: 3 };
    const proof = { 'X-Step-Up-Challenge': 'c1', 'X-Step-Up-Proof': 'p1' };
    const prove = jest.fn(() => Promise.resolve(proof));
    beforeEach(() => prove.mockClear());

    it('is shown as it leaves, and takes the headers that this gives', async () => {
      const { client, asked } = setUp([{ status: 200, body: { ok: true } }]);
      await client.send('post', PROBE, { as: 'member', body, prove });
      expect(prove).toHaveBeenCalledWith({
        method: 'POST',
        path: PROBE,
        body: asked[0]?.init.body as string,
      });
      expect(asked[0]?.headers).toMatchObject({ ...proof, 'Idempotency-Key': 'key-1' });
    });

    it('is shown by the path that is sent, without the question behind it', async () => {
      const { client, asked } = setUp([{ status: 200, body: {} }]);
      await client.send('get', '/v1/me/entries', { as: 'member', query: { limit: 2 }, prove });
      const { pathname, search } = new URL(asked[0]?.url ?? '');
      expect(search).toBe('?limit=2');
      expect(prove).toHaveBeenCalledWith({ method: 'GET', path: pathname, body: '' });
    });

    it('is the same one after a renewal, with nothing asked again', async () => {
      const { client, asked } = setUp([
        refusal(401, 'sign_in_required'),
        { status: 200, body: { ok: true } },
      ]);
      await client.send('post', PROBE, { as: 'member', body, prove });
      expect(prove).toHaveBeenCalledTimes(1);
      const [one, other] = asked.map(({ headers }) => headers);
      expect(other).toEqual({ ...one, Authorization: 'Bearer cca_second' });
      expect(one).toMatchObject(proof);
    });

    it('is shown before it is packed, and as an empty text where it has no body', async () => {
      const answer = { status: 200, body: { ok: true } };
      const { client, asked } = setUp([answer, answer], {}, () => new Uint8Array([1, 2, 3]));
      await client.send('post', PROBE, { as: 'member', body, prove, packed: true });
      expect(asked[0]?.init.body).toEqual(new Uint8Array([1, 2, 3]));
      await client.send('post', '/v1/step-up/challenge', { as: 'member', prove });
      const shown = prove.mock.calls.map((call: unknown[]) => (call[0] as { body: string }).body);
      expect(shown).toEqual([JSON.stringify(body), '']);
    });

    it('does not leave where nobody vouches for it', async () => {
      const { client, asked } = setUp([]);
      const no = () => Promise.reject(new Error('not unlocked'));
      const sent = client.send('post', PROBE, { as: 'member', body, prove: no });
      await expect(sent).rejects.toThrow('not unlocked');
      expect(asked).toHaveLength(0);
    });
  });

  it('turns an error into its code, its numbers and its fallback sentence', async () => {
    const { client } = setUp([
      refusal(429, 'otp_wait', { retry_after_seconds: 12 }),
      refusal(422, 'code_wrong', { params: { tries_left: 4 } }),
    ]);
    const limit = client.send('post', '/v1/signin/otp/request', askForCode);
    await expect(limit).rejects.toMatchObject({
      status: 429,
      code: 'otp_wait',
      retryAfterSeconds: 12,
      fallback: MESSAGE,
      requestId: 'r1',
      params: {},
    });
    const wrong = client.send('post', '/v1/signin/otp/request', askForCode);
    await expect(wrong).rejects.toMatchObject({ params: { tries_left: 4 } });
  });

  it.each<[string, Reply | Error, NoAnswer['reason']]>([
    ['no network', new TypeError('Network request failed'), 'out_of_reach'],
    ['a page of another server', { status: 200, text: '<html>Sign in</html>' }, 'unreadable'],
    ['an error that is not ours', { status: 502, body: { detail: 'x' } }, 'unreadable'],
  ])('knows no answer: %s', async (_name, reply, reason) => {
    const { client } = setUp([reply]);
    const failed = client.send('post', '/v1/signin/otp/request', askForCode);
    await expect(failed).rejects.toEqual(new NoAnswer(reason));
  });

  const untilCut = (signal: AbortSignal | null | undefined) =>
    new Promise<never>((_ends, fail) => {
      signal?.addEventListener('abort', () => fail(new Error('Aborted')));
    });

  it.each<[string, typeof fetch]>([
    ['nothing comes', (_url, init) => untilCut(init?.signal)],
    [
      'an answer begins and never ends',
      (_url, init) =>
        Promise.resolve({ status: 200, text: () => untilCut(init?.signal) } as unknown as Response),
    ],
    // One request that never ends would be the last one: no run of the engine could follow it.
    ['the phone does not heed that it is called off', () => new Promise(() => undefined)],
    [
      'an answer begins and never ends, and the phone does not heed that it is called off',
      () =>
        Promise.resolve({
          status: 200,
          text: () => new Promise<string>(() => undefined),
        } as unknown as Response),
    ],
  ])('gives up after its time limit where %s', async (_what, fetch) => {
    jest.useFakeTimers();
    try {
      const client = createClient({
        ...{ baseUrl: 'https://a.example', appVersion: '1', appBuild: '1', osVersion: '14' },
        platform: 'ios',
        credentials: {
          installId: () => 'i',
          accessToken: () => null,
          renew: () => Promise.resolve(null),
        },
        newKey: () => 'k',
        fetch,
      });
      const failed = expect(
        client.send('post', '/v1/signin/otp/request', askForCode),
      ).rejects.toMatchObject({ reason: 'too_slow' });
      await jest.advanceTimersByTimeAsync(TIME_LIMIT_MS);
      await failed;
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('an access token that is over', () => {
  const end = (client: ReturnType<typeof setUp>['client']) =>
    client.send('post', '/v1/signin/end', { as: 'member' });

  it('is renewed once, and the request repeated once with the same key', async () => {
    const renew = jest.fn(() => Promise.resolve<string | null>('cca_second'));
    const { client, asked } = setUp([refusal(401, 'sign_in_required'), { status: 204 }], { renew });
    await expect(end(client)).resolves.toBeUndefined();
    expect(renew.mock.calls).toEqual([['cca_first']]);
    expect(
      asked.map(({ headers }) => [headers['Authorization'], headers['Idempotency-Key']]),
    ).toEqual([
      ['Bearer cca_first', 'key-1'],
      ['Bearer cca_second', 'key-1'],
    ]);
  });

  it('is not renewed a second time', async () => {
    const { client, asked } = setUp([
      refusal(401, 'sign_in_required'),
      refusal(401, 'sign_in_required'),
    ]);
    await expect(end(client)).rejects.toMatchObject({ code: 'sign_in_required' });
    expect(asked).toHaveLength(2);
  });

  it('is not renewed for another refusal, for nobody, or without a session', async () => {
    const renew = jest.fn(() => Promise.resolve<string | null>(null));
    const over = setUp([refusal(401, 'session_expired')], { renew });
    await expect(end(over.client)).rejects.toMatchObject({ code: 'session_expired' });
    const nobody = setUp([refusal(401, 'sign_in_required')], { renew });
    await expect(
      nobody.client.send('post', '/v1/signin/otp/request', askForCode),
    ).rejects.toBeInstanceOf(ServerError);
    expect(nobody.asked[0]?.headers).not.toHaveProperty('Authorization');
    const signedOut = setUp([refusal(401, 'sign_in_required')], { renew, accessToken: () => null });
    await expect(end(signedOut.client)).rejects.toBeInstanceOf(ServerError);
    expect(renew).not.toHaveBeenCalled();
  });

  it('gives the answer of the renewal when that is refused', async () => {
    const { client, asked } = setUp([refusal(401, 'sign_in_required')], {
      renew: () => Promise.reject(new NoAnswer('out_of_reach')),
    });
    await expect(end(client)).rejects.toEqual(new NoAnswer('out_of_reach'));
    expect(asked).toHaveLength(1);
  });
});

describe('asking in the name of one member', () => {
  const end = (client: ReturnType<typeof setUp>['client'], as: Asker) =>
    client.send('post', '/v1/signin/end', { as });

  it('goes with the session of that member, renewed like any other', async () => {
    const accessToken = jest.fn(() => 'cca_first');
    const { client, asked } = setUp([refusal(401, 'sign_in_required'), { status: 204 }], {
      accessToken,
    });
    await end(client, { member: 'anna' });
    expect(accessToken.mock.calls).toEqual([['anna']]);
    expect(asked.map(({ headers }) => headers['Authorization'])).toEqual([
      'Bearer cca_first',
      'Bearer cca_second',
    ]);
  });

  it('asks nothing where the phone holds no session of theirs', async () => {
    const { client, asked } = setUp([], { accessToken: () => null });
    await expect(end(client, { member: 'anna' })).rejects.toBeInstanceOf(NoSignIn);
    expect(asked).toEqual([]);
  });

  it('sends the upload credential alone, and never renews or repeats for it', async () => {
    const accessToken = jest.fn(() => 'cca_first');
    const renew = jest.fn(() => Promise.resolve('cca_second'));
    const { client, asked } = setUp([refusal(401, 'sign_in_required')], { accessToken, renew });
    await expect(end(client, { uploadCredential: 'ccu_anna' })).rejects.toBeInstanceOf(ServerError);
    expect(asked).toHaveLength(1);
    expect(asked[0]?.headers).toMatchObject({ 'X-Upload-Credential': 'ccu_anna' });
    expect(asked[0]?.headers).not.toHaveProperty('Authorization');
    expect(accessToken).not.toHaveBeenCalled();
    expect(renew).not.toHaveBeenCalled();
  });

  it('gives no other asker the header of the credential', async () => {
    const { client, asked } = setUp([{ status: 204 }, { status: 204 }, { status: 204 }]);
    for (const as of ['member', 'nobody', { member: 'anna' }] as const) await end(client, as);
    for (const { headers } of asked) expect(headers).not.toHaveProperty('X-Upload-Credential');
  });
});

describe('a route where nothing but 200 is an answer', () => {
  it.each([201, 202, 203, 204, 206, 304])(
    'takes no %i for one, whatever it says',
    async (status) => {
      const { client } = setUp([{ status, body: { resend_after_seconds: 30 } }]);
      const asked = client.send('post', '/v1/signin/otp/request', { ...askForCode, status: 200 });
      await expect(asked).rejects.toEqual(new NoAnswer('unreadable'));
    },
  );

  it('takes the 200, and still tells a refusal by its code', async () => {
    const said = { resend_after_seconds: 30 };
    const { client } = setUp([{ status: 200, body: said }, refusal(403, 'phone_lost')]);
    const ask = () => client.send('post', '/v1/signin/otp/request', { ...askForCode, status: 200 });
    await expect(ask()).resolves.toEqual(said);
    await expect(ask()).rejects.toMatchObject({ code: 'phone_lost' });
  });
});

describe('a request that is packed', () => {
  const pack = (text: string) => new TextEncoder().encode(`packed ${text}`);
  const said = { status: 202, body: { resend_after_seconds: 30, expires_in_seconds: 300 } };

  it('goes in the bytes of the packer, says so, and is asked again in the same', async () => {
    const { client, asked } = setUp([refusal(401, 'sign_in_required'), { status: 204 }], {}, pack);
    await client.send('post', '/v1/signin/end', {
      ...{ as: 'member', packed: true },
      body: { mobile: '0912345678' } as never,
    });
    expect(asked).toHaveLength(2);
    for (const { init, headers } of asked) {
      expect(init.body).toEqual(pack('{"mobile":"0912345678"}'));
      expect(headers).toMatchObject({
        'Content-Type': 'application/json',
        'Content-Encoding': 'gzip',
      });
    }
  });

  it('goes as it is where nobody asked for it, or nothing can pack it', async () => {
    for (const [packed, packer] of [
      [false, pack],
      [undefined, pack],
      [true, undefined],
    ] as const) {
      const { client, asked } = setUp([said], {}, packer);
      const request = packed === undefined ? askForCode : { ...askForCode, packed };
      await client.send('post', '/v1/signin/otp/request', request);
      expect(asked[0]?.init.body).toBe('{"mobile":"0912345678"}');
      expect(asked[0]?.headers).not.toHaveProperty('Content-Encoding');
    }
  });
});

describe('a request that is ended from outside', () => {
  const end = (client: ReturnType<typeof setUp>['client'], signal: AbortSignal) =>
    client.send('post', '/v1/signin/end', { as: { member: 'anna' }, signal });
  const never = () => new Promise<never>(() => undefined);

  it('is over at once, and that is no failure of the network', async () => {
    const stop = new AbortController();
    const cut = jest.fn();
    const client = createClient({
      ...{ baseUrl: 'https://a.example', appVersion: '1', appBuild: '1', osVersion: '14' },
      platform: 'ios',
      credentials: {
        installId: () => 'i',
        accessToken: () => 'cca_first',
        renew: () => Promise.resolve(null),
      },
      newKey: () => 'k',
      fetch: (_url, init) =>
        new Promise((_ends, fail) => {
          init?.signal?.addEventListener('abort', () => {
            cut();
            fail(new Error('Aborted'));
          });
        }),
    });
    const ended = expect(end(client, stop.signal)).rejects.toEqual(new NoAnswer('stopped'));
    await new Promise((soon) => setTimeout(soon, 0));
    stop.abort();
    await ended;
    expect(cut).toHaveBeenCalledTimes(1);
    // And one that was ended before it began asks nothing.
    await expect(end(client, stop.signal)).rejects.toEqual(new NoAnswer('stopped'));
    expect(cut).toHaveBeenCalledTimes(1);
  });

  it.each<[string, Partial<Credentials>, (Reply | Error)[]]>([
    ['the renewal before it', { renewIfDue: never }, []],
    ['the renewal after a refusal', { renew: never }, [refusal(401, 'sign_in_required')]],
  ])('does not wait for %s', async (_what, credentials, replies) => {
    const stop = new AbortController();
    const { client } = setUp(replies, credentials);
    const ended = expect(end(client, stop.signal)).rejects.toEqual(new NoAnswer('stopped'));
    await new Promise((soon) => setTimeout(soon, 0));
    stop.abort();
    await ended;
  });
});

describe('a token whose time is nearly over', () => {
  const end = (client: ReturnType<typeof setUp>['client'], as: Asker) =>
    client.send('post', '/v1/signin/end', { as });

  it('is renewed before the request, which goes with the new one', async () => {
    let token = 'cca_first';
    const renewIfDue = jest.fn(() => {
      token = 'cca_second';
      return Promise.resolve();
    });
    const { client, asked } = setUp([{ status: 204 }, { status: 204 }], {
      renewIfDue,
      accessToken: () => token,
    });
    await end(client, { member: 'anna' });
    await end(client, 'member');
    expect(renewIfDue.mock.calls).toEqual([['anna'], [undefined]]);
    expect(asked.map(({ headers }) => headers['Authorization'])).toEqual([
      'Bearer cca_second',
      'Bearer cca_second',
    ]);
  });

  it('is asked about only where there is one, and never on the credential', async () => {
    const renewIfDue = jest.fn(() => Promise.resolve());
    const { client, asked } = setUp([{ status: 204 }, { status: 204 }], {
      renewIfDue,
      accessToken: () => null,
    });
    await expect(end(client, { member: 'anna' })).rejects.toBeInstanceOf(NoSignIn);
    await end(client, 'nobody');
    await end(client, { uploadCredential: 'ccu_anna' });
    expect(renewIfDue).not.toHaveBeenCalled();
    expect(asked).toHaveLength(2);
  });

  it('is nobody’s where someone else has signed in during the renewal', async () => {
    let isAnna = true;
    const { client, asked } = setUp([], {
      accessToken: (memberId) => (isAnna && memberId === 'anna' ? 'cca_first' : null),
      renewIfDue: () => {
        isAnna = false;
        return Promise.resolve();
      },
    });
    await expect(end(client, { member: 'anna' })).rejects.toBeInstanceOf(NoSignIn);
    expect(asked).toEqual([]);
  });

  it('ends the request with the server’s word that the session is over', async () => {
    const { client, asked } = setUp([], {
      renewIfDue: () => Promise.reject(errorFrom(401, refusal(401, 'session_expired').body)),
    });
    await expect(end(client, { member: 'anna' })).rejects.toMatchObject({
      code: 'session_expired',
    });
    expect(asked).toEqual([]);
  });
});
