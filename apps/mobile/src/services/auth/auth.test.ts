/** @jest-environment node */
import type { Client } from '@/network/client';
import { NoAnswer, ServerError } from '@/network/errors';

import { createAuth, type SignedIn } from './auth';

type Sent = { route: string; repeatKey?: string; body: Record<string, unknown> };
type Reply = object | Error;

const refusal = (status: number, code: string) =>
  new ServerError(status, { code, message: { kn: 'ಇಲ್ಲ.', en: 'No.' } });

/** A phone: its key store and its files outlive the app, and an app can be installed again. */
class Phone {
  readonly keys = new Map<string, string>();
  marked = false;
  keyStoreFails = false;
  readonly sent: Sent[] = [];
  replies: Reply[] = [];
  #ids = 0;

  start() {
    const server: Client = {
      send: (_method, route, request) => {
        const { repeatKey, body } = request as { repeatKey?: string; body?: object };
        this.sent.push({ route, repeatKey, body: { ...body } });
        const reply = this.replies.shift();
        if (reply === undefined) throw new Error(`No reply to ${route}`);
        return reply instanceof Error ? Promise.reject(reply) : (Promise.resolve(reply) as never);
      },
    };
    const answering = <T>(value: () => T) =>
      this.keyStoreFails ? Promise.reject(new Error('locked')) : Promise.resolve(value());
    return createAuth({
      server,
      keys: {
        get: (name) => answering(() => this.keys.get(name) ?? null),
        set: (name, value) => answering(() => void this.keys.set(name, value)),
      },
      firstRun: { isMarked: () => this.marked, mark: () => void (this.marked = true) },
      newId: () => `id-${++this.#ids}`,
      now: () => 1_000_000,
      language: () => 'kn',
      phone: { platform: 'ios', osVersion: '18', model: 'Synthetic One' },
    });
  }

  async open() {
    const auth = this.start();
    await auth.open();
    return auth;
  }
}

const ANNA = '0912345678';
const BELA = '0987654321';
const sentCode = { resend_after_seconds: 30, expires_in_seconds: 300 };
const signedIn = (member: string, more: object = {}) => ({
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
const renewed = (at: number) => ({
  access_token: `cca_new_${at}`,
  access_expires_in: 3600,
  refresh_token: `ccr_new_${at}`,
  server_time: '2026-12-22T10:00:00Z',
});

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
    expect(auth.state()).toEqual({ stage: 'open', memberId: null, mobile: null, asked: null });
    await signIn(phone, auth, ANNA, signedIn('anna'));

    expect(auth.state()).toMatchObject({ memberId: 'anna', mobile: ANNA });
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
    expect(again.state()).toMatchObject({ memberId: 'anna', mobile: ANNA });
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

describe('an app that is installed again', () => {
  it('ignores the old tokens, makes a new install ID, and asks for everything anew', async () => {
    const phone = new Phone();
    const before = await phone.open();
    await signIn(phone, before, ANNA, signedIn('anna'));
    // An iPhone keeps the key store and removes the files.
    phone.marked = false;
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

  it('is not what a key store that does not answer looks like', async () => {
    const phone = new Phone();
    await signIn(phone, await phone.open(), ANNA, signedIn('anna'));
    const kept = new Map(phone.keys);
    phone.keyStoreFails = true;
    const auth = await phone.open();
    expect(auth.state()).toMatchObject({ stage: 'failed', memberId: null });
    phone.keyStoreFails = false;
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
