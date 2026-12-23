/** @jest-environment node */
import { ANNA, BELA, Phone, refusal, renewed, sentCode, signedIn, type Reply } from '@/dev/phone';
import { NoAnswer } from '@/network/errors';
import { KEY_STORE_LIMIT_MS, KeyStoreSilent } from '@/storage/key-manager';

import type { SignedIn } from './auth';

async function signIn(
  phone: Phone,
  auth: ReturnType<Phone['start']>,
  mobile: string,
  given: Reply,
) {
  phone.replies = [sentCode, given];
  await auth.requestCode(mobile);
  await auth.verifyCode('123456');
}

const lastSent = (phone: Phone) => phone.sent.at(-1);

describe('signing in', () => {
  it('leaves a session, the device and the upload credential on the phone', async () => {
    const phone = new Phone();
    const auth = await phone.open();
    expect(auth.state()).toEqual({
      stage: 'open',
      memberId: null,
      name: null,
      device: null,
      mobile: null,
      asked: null,
    });
    await signIn(phone, auth, ANNA, signedIn('anna'));

    const anna = { memberId: 'anna', device: { id: 'device-of-anna', code: 'K7FM' }, mobile: ANNA };
    expect(auth.state()).toMatchObject(anna);
    expect(await auth.holdings()).toEqual({ session: true, device: true, upload: true });
    expect([...phone.keys.keys()].sort()).toEqual([
      'device.anna',
      'install.id',
      'member.current',
      'members.here',
      'session.anna',
      'upload.anna',
    ]);
    expect(lastSent(phone)?.body).toEqual({
      mobile: ANNA,
      code: '123456',
      language: 'kn',
      has_upload_credential: false,
      platform: 'ios',
      os_version: '18',
      model: 'Synthetic One',
    });
    // It holds over a restart.
    const again = await phone.open();
    expect(again.state()).toMatchObject(anna);
    expect(again.accessToken()).toBe('cca_anna');
    expect(again.installId()).toBe(auth.installId());
  });

  it('tells the handlers, and is not done when one of them fails', async () => {
    const phone = new Phone();
    const auth = await phone.open();
    const heard: SignedIn[] = [];
    let fails = true;
    auth.onSignedIn((event) => {
      if (fails) throw new Error('no key');
      heard.push(event);
    });
    phone.replies = [sentCode, signedIn('anna'), signedIn('anna')];
    await auth.requestCode(ANNA);
    await expect(auth.verifyCode('123456')).rejects.toThrow('no key');
    expect(auth.state().memberId).toBeNull();
    expect((await phone.open()).state().memberId).toBeNull();
    // The member presses again: the same key, so the server gives this sign-in once more.
    fails = false;
    await auth.verifyCode('123456');
    expect(heard).toEqual([
      { memberId: 'anna', deviceId: 'device-of-anna', deviceCode: 'K7FM', firstOnThisPhone: true },
    ]);
    const [, first, second] = phone.sent;
    expect(second?.repeatKey).toBe(first?.repeatKey);
  });

  it('repeats a lost act with its key, and a refused one with a new key', async () => {
    const phone = new Phone();
    const auth = await phone.open();
    phone.replies = [new NoAnswer('too_slow'), refusal(503, 'try_later'), sentCode];
    await expect(auth.requestCode(ANNA)).rejects.toThrow();
    await expect(auth.requestCode(ANNA)).rejects.toThrow();
    await auth.requestCode(ANNA);
    phone.replies = [new NoAnswer('too_slow'), refusal(422, 'code_wrong'), signedIn('anna')];
    await expect(auth.verifyCode('111111')).rejects.toThrow();
    await expect(auth.verifyCode('111111')).rejects.toThrow();
    await auth.verifyCode('123456');
    const keys = phone.sent.map(({ repeatKey }) => repeatKey);
    expect(keys[0]).toBe(keys[1]);
    expect(keys[3]).toBe(keys[4]);
    expect(new Set(keys).size).toBe(4);
  });

  it('sends the IDs that this phone holds for the number, and only for that number', async () => {
    const phone = new Phone();
    const auth = await phone.open();
    await signIn(phone, auth, ANNA, signedIn('anna'));
    await signIn(phone, auth, BELA, signedIn('bela'));
    expect(lastSent(phone)?.body).not.toHaveProperty('member_id');
    // Anna again, after Bela: her own IDs, and nothing of Bela's.
    await signIn(phone, auth, ANNA, signedIn('anna', { upload_credential: null }));
    expect(lastSent(phone)?.body).toMatchObject({
      has_upload_credential: true,
      member_id: 'anna',
      device_id: 'device-of-anna',
      device_code: 'K7FM',
    });
    // Nothing of either was taken away.
    expect(await auth.holdings()).toEqual({ session: true, device: true, upload: true });
    expect(phone.keys.get('upload.anna')).toContain('ccu_anna');
    expect(phone.keys.get('upload.bela')).toContain('ccu_bela');
    expect(phone.keys.get('session.bela')).toContain('ccr_bela');
  });
});

describe('the name of the member', () => {
  it('is what the server gave at the sign-in, and is there after a restart', async () => {
    const phone = new Phone();
    const auth = await phone.open();
    await signIn(phone, auth, ANNA, signedIn('anna', { name: 'Anna S' }));
    expect(auth.state().name).toBe('Anna S');
    await signIn(phone, auth, BELA, signedIn('bela', { name: 'Bela S' }));
    expect(auth.state().name).toBe('Bela S');
    expect((await phone.open()).state()).toMatchObject({ memberId: 'bela', name: 'Bela S' });
  });

  it('is not known where a sign-in of an earlier build did not keep it', async () => {
    const phone = new Phone();
    await signIn(phone, await phone.open(), ANNA, signedIn('anna'));
    const entry = JSON.parse(phone.keys.get('device.anna') ?? '') as { held: { name?: string } };
    expect(entry.held.name).toBe('Synthetika');
    delete entry.held.name;
    phone.keys.set('device.anna', JSON.stringify(entry));
    expect((await phone.open()).state()).toMatchObject({ memberId: 'anna', name: null });
  });
});

describe('the upload credential', () => {
  it('is that of the member who is named, whoever is signed in', async () => {
    const phone = new Phone();
    const auth = await phone.open();
    await signIn(phone, auth, ANNA, signedIn('anna'));
    await signIn(phone, auth, BELA, signedIn('bela'));
    expect(await auth.uploadCredential('anna')).toBe('ccu_anna');
    expect(await auth.uploadCredential('bela')).toBe('ccu_bela');
    expect(await auth.uploadCredential('nobody')).toBeNull();
  });
});

describe('an app that is installed again', () => {
  it('ignores the old tokens, makes a new install ID, and asks for everything anew', async () => {
    const phone = new Phone();
    const before = await phone.open();
    await signIn(phone, before, ANNA, signedIn('anna'));
    phone.disk.reinstall();
    const after = await phone.open();
    expect(after.state().memberId).toBeNull();
    expect(after.accessToken()).toBeNull();
    expect(after.installId()).not.toBe(before.installId());
    // Also at the next start, when the marker is there again.
    const later = await phone.open();
    expect(later.state().memberId).toBeNull();
    expect(later.installId()).toBe(after.installId());

    await signIn(phone, later, ANNA, signedIn('anna'));
    expect(lastSent(phone)?.body).toMatchObject({ has_upload_credential: false });
    expect(lastSent(phone)?.body).not.toHaveProperty('device_id');
  });

  it('asks for a sign-in where the name of the phone was lost, which every reference needs', async () => {
    const phone = new Phone();
    await signIn(phone, await phone.open(), ANNA, signedIn('anna'));
    phone.keys.delete('device.anna');
    const auth = await phone.open();
    expect(auth.state()).toMatchObject({ stage: 'open', memberId: null, device: null });
    await signIn(phone, auth, ANNA, signedIn('anna'));
    expect(auth.state()).toMatchObject({ memberId: 'anna', device: { code: 'K7FM' } });
  });

  it('is not what a key store that does not answer looks like', async () => {
    const phone = new Phone();
    await signIn(phone, await phone.open(), ANNA, signedIn('anna'));
    const kept = new Map(phone.keys);
    phone.silent = /./;
    const auth = await phone.open();
    expect(auth.state()).toMatchObject({ stage: 'failed', memberId: null });
    phone.silent = null;
    await auth.open();
    expect(auth.state()).toMatchObject({ stage: 'open', memberId: 'anna' });
    expect(phone.keys).toEqual(kept);
  });
});

describe('renewing the session', () => {
  async function signedInPhone() {
    const phone = new Phone();
    const auth = await phone.open();
    await signIn(phone, auth, ANNA, signedIn('anna'));
    phone.sent.length = 0;
    return { phone, auth };
  }

  it('is one request for all who ask at once, and keeps the new tokens', async () => {
    const { phone, auth } = await signedInPhone();
    phone.replies = [renewed(1)];
    expect(await Promise.all([auth.renew('cca_anna'), auth.renew('cca_anna')])).toEqual([
      'cca_new_1',
      'cca_new_1',
    ]);
    // One who comes back late with the old token gets the newest, without a request.
    expect(await auth.renew('cca_anna')).toBe('cca_new_1');
    expect(phone.sent).toHaveLength(1);
    expect((await phone.open()).accessToken()).toBe('cca_new_1');
  });

  it('uses the same token again when the answer was lost', async () => {
    const { phone, auth } = await signedInPhone();
    phone.replies = [new NoAnswer('too_slow'), new NoAnswer('too_slow'), renewed(3)];
    await expect(auth.renew('cca_anna')).rejects.toThrow();
    await expect(auth.renew('cca_anna')).rejects.toThrow();
    await auth.renew('cca_anna');
    expect(phone.sent.map(({ body }) => body['refresh_token'])).toEqual(Array(3).fill('ccr_anna'));
  });

  it('that is refused leaves the member and everything the phone holds', async () => {
    const { phone, auth } = await signedInPhone();
    const kept = new Map(phone.keys);
    phone.replies = [refusal(401, 'session_expired')];
    await expect(auth.renew('cca_anna')).rejects.toMatchObject({ code: 'session_expired' });
    expect(auth.state().memberId).toBe('anna');
    expect(phone.keys).toEqual(kept);
  });

  it('never gives a member the token of another', async () => {
    const { phone, auth } = await signedInPhone();
    await signIn(phone, auth, BELA, signedIn('bela'));
    expect(await auth.renew('cca_anna')).toBeNull();
    expect(auth.accessToken()).toBe('cca_bela');
  });

  it('names no token where the session is not that of the member who is asked for', async () => {
    const { phone, auth } = await signedInPhone();
    expect(auth.accessToken('anna')).toBe('cca_anna');
    expect(auth.accessToken('bela')).toBeNull();
    await signIn(phone, auth, BELA, signedIn('bela'));
    expect(auth.accessToken('anna')).toBeNull();
    expect(auth.accessToken('bela')).toBe('cca_bela');
    expect((await new Phone().open()).accessToken('anna')).toBeNull();
  });

  it('does not write over the tokens of a sign-in that ran beside it', async () => {
    const { phone, auth } = await signedInPhone();
    phone.replies = [sentCode];
    await auth.requestCode(ANNA);
    let answerRenewal: (given: object) => void = () => undefined;
    phone.replies = [
      new Promise((answer) => {
        answerRenewal = answer;
      }),
      signedIn('anna', { access_token: 'cca_fresh', refresh_token: 'ccr_fresh' }),
    ];
    const renewal = auth.renew('cca_anna');
    await auth.verifyCode('123456');
    answerRenewal(renewed(1));
    expect(await renewal).toBeNull();
    expect(auth.accessToken()).toBe('cca_fresh');
    expect(phone.keys.get('session.anna')).toContain('ccr_fresh');
  });
});

describe('a token whose time is nearly over', () => {
  const MINUTE = 60 * 1000;
  /** Signed in at this moment, for as long as the server says. */
  async function signedInFor(seconds: number, phone = new Phone()) {
    const auth = await phone.open();
    await signIn(phone, auth, ANNA, signedIn('anna', { access_expires_in: seconds }));
    phone.sent.length = 0;
    return { phone, auth };
  }
  const pass = (ms: number) => jest.setSystemTime(Date.now() + ms);

  beforeEach(() => jest.useFakeTimers({ now: new Date('2027-03-08T05:46:03Z') }));
  afterEach(() => jest.useRealTimers());

  it('goes for a new one in its last five minutes, and not before', async () => {
    const { phone, auth } = await signedInFor(3600);
    pass(55 * MINUTE - 1);
    await auth.renewIfDue('anna');
    expect(phone.sent).toEqual([]);
    pass(1);
    phone.replies = [renewed(1)];
    await auth.renewIfDue('anna');
    expect(auth.accessToken('anna')).toBe('cca_new_1');
    // The new one has its own hour.
    await auth.renewIfDue('anna');
    expect(phone.sent).toHaveLength(1);
  });

  it('is known over a restart of the app too', async () => {
    const { phone } = await signedInFor(12 * 3600);
    pass(12 * 60 * MINUTE - 5 * MINUTE);
    const auth = await phone.open();
    phone.replies = [renewed(1)];
    await auth.renewIfDue();
    expect(auth.accessToken()).toBe('cca_new_1');
  });

  it('is renewed once for ten who ask at the same time', async () => {
    const { phone, auth } = await signedInFor(3600);
    pass(56 * MINUTE);
    phone.replies = [renewed(1)];
    await Promise.all(Array.from({ length: 10 }, () => auth.renewIfDue('anna')));
    expect(phone.sent).toHaveLength(1);
  });

  it('is not renewed at every request where the server gives it a few minutes only', async () => {
    const { phone, auth } = await signedInFor(4 * 60);
    pass(2 * MINUTE - 1);
    await auth.renewIfDue('anna');
    expect(phone.sent).toEqual([]);
  });

  it('is left to the server where the phone cannot know its age', async () => {
    const { phone, auth } = await signedInFor(3600);
    // The clock went back, and then the entry is one of an earlier build.
    pass(-3 * 365 * 24 * 60 * MINUTE);
    await auth.renewIfDue('anna');
    const entry = JSON.parse(phone.keys.get('session.anna') ?? '') as { held: object };
    entry.held = { accessToken: 'cca_old', refreshToken: 'ccr_old' };
    phone.keys.set('session.anna', JSON.stringify(entry));
    const earlier = await phone.open();
    await earlier.renewIfDue('anna');
    expect(earlier.accessToken('anna')).toBe('cca_old');
    expect(earlier.serverTime()).toBeNull();
    expect(phone.sent).toEqual([]);
  });

  it('is nobody else’s business', async () => {
    const { phone, auth } = await signedInFor(3600);
    pass(59 * MINUTE);
    await auth.renewIfDue('bela');
    await (await new Phone().open()).renewIfDue();
    expect(phone.sent).toEqual([]);
  });

  it('goes on being used where there was no answer', async () => {
    const { phone, auth } = await signedInFor(3600);
    pass(56 * MINUTE);
    phone.replies = [new NoAnswer('too_slow'), refusal(503, 'try_later'), new Error('phone')];
    for (let time = 0; time < 3; time += 1) await auth.renewIfDue('anna');
    expect(auth.accessToken('anna')).toBe('cca_anna');
    expect(phone.sent).toHaveLength(3);
  });

  it.each<[number, string]>([
    [401, 'session_expired'],
    [403, 'member_switched_off'],
    [403, 'frozen'],
  ])('tells who asked that the session is over: %i %s', async (status, code) => {
    const { phone, auth } = await signedInFor(3600);
    pass(56 * MINUTE);
    phone.replies = [refusal(status, code)];
    await expect(auth.renewIfDue('anna')).rejects.toMatchObject({ code });
  });
});

describe('a key store that does not answer', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  async function signedInPhone() {
    const phone = new Phone();
    const auth = await phone.open();
    await signIn(phone, auth, ANNA, signedIn('anna'));
    phone.sent.length = 0;
    return { phone, auth };
  }

  it('keeps nobody waiting for the credential', async () => {
    const { phone, auth } = await signedInPhone();
    phone.hanging = /^upload\./;
    const asked = expect(auth.uploadCredential('anna')).rejects.toThrow(KeyStoreSilent);
    await jest.advanceTimersByTimeAsync(KEY_STORE_LIMIT_MS);
    await asked;
    phone.answerAtLast();
    expect(await auth.uploadCredential('anna')).toBe('ccu_anna');
    expect(jest.getTimerCount()).toBe(0);
  });

  it('gives no token that was not kept, and the next renewal is another one', async () => {
    const { phone, auth } = await signedInPhone();
    phone.hanging = /^session\./;
    phone.replies = [renewed(1), renewed(2)];
    const first = expect(auth.renew('cca_anna')).rejects.toThrow(KeyStoreSilent);
    await jest.advanceTimersByTimeAsync(KEY_STORE_LIMIT_MS);
    await first;
    expect(auth.accessToken()).toBe('cca_anna');
    const second = auth.renew('cca_anna');
    await jest.advanceTimersByTimeAsync(KEY_STORE_LIMIT_MS / 2);
    // Both are written now, and the newer one is the last.
    phone.answerAtLast();
    expect(await second).toBe('cca_new_2');
    expect(phone.sent.map(({ body }) => body['refresh_token'])).toEqual(['ccr_anna', 'ccr_anna']);
    expect((await phone.open()).accessToken()).toBe('cca_new_2');
  });

  it('keeps nobody from signing in, though the tokens of the one before are never written', async () => {
    const { phone, auth } = await signedInPhone();
    phone.hanging = /^session\.anna/;
    phone.replies = [renewed(1)];
    const renewal = expect(auth.renew('cca_anna')).rejects.toThrow(KeyStoreSilent);
    await jest.advanceTimersByTimeAsync(KEY_STORE_LIMIT_MS);
    await renewal;
    const signing = signIn(phone, auth, BELA, signedIn('bela'));
    await jest.advanceTimersByTimeAsync(KEY_STORE_LIMIT_MS);
    await signing;
    expect(auth.accessToken('bela')).toBe('cca_bela');
    expect((await phone.open()).accessToken('bela')).toBe('cca_bela');
  });
});
