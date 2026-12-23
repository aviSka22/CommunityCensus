import type { Language } from '@/i18n';
import type { Client, Credentials } from '@/network/client';
import { ServerError } from '@/network/errors';
import type { FirstRun } from '@/storage/first-run';
import { KeyStoreSilent } from '@/storage/key-manager';
import type { KeyStore } from '@/storage/ports';

import {
  INSTALL_ID,
  openEntries,
  type DeviceEntry,
  type Entries,
  type SessionEntry,
} from './entries';

/** A member has signed in and the phone holds everything of it. The local store opens their file. */
export interface SignedIn {
  readonly memberId: string;
  readonly deviceId: string;
  readonly deviceCode: string;
  readonly firstOnThisPhone: boolean;
}

/** What the server calls this phone, for one member. */
export interface ThisDevice {
  readonly id: string;
  readonly code: string;
}

/** The number that a code was sent to, while its member types it. In memory only. */
export interface Asked {
  readonly mobile: string;
  /** By the phone's clock, for counting down. The server decides. */
  readonly nextCodeAt: number;
}

export interface AuthState {
  /** `failed` when the key store does not answer. It never means that nothing is there. */
  readonly stage: 'opening' | 'failed' | 'open';
  /** Stays when the session ends: collecting never waits for a sign-in. */
  readonly memberId: string | null;
  /** Null only where there is no member. */
  readonly device: ThisDevice | null;
  /** The number that this member signed in with, for signing in again. */
  readonly mobile: string | null;
  readonly asked: Asked | null;
}

export interface AuthParts {
  readonly server: Client;
  readonly keys: KeyStore;
  readonly firstRun: FirstRun;
  readonly newId: () => string;
  readonly now: () => number;
  readonly language: () => Language;
  readonly phone: {
    readonly platform: 'android' | 'ios';
    readonly osVersion: string;
    readonly model: string;
  };
}

export interface Auth extends Required<Credentials> {
  readonly state: () => AuthState;
  readonly subscribe: (listener: () => void) => () => void;
  /** Reads who is signed in. Again after `failed`. */
  open(): Promise<void>;
  requestCode(mobile: string): Promise<void>;
  /** Signs in with the code that was sent to the number asked for. */
  verifyCode(code: string): Promise<void>;
  /** The handler is waited for, and its failure fails the sign-in, which can then be repeated. */
  onSignedIn(handler: (signedIn: SignedIn) => Promise<void> | void): () => void;
  /** For the sender alone, after the server's own word that it is time (security.md, section 4). */
  uploadCredential(memberId: string): Promise<string | null>;
  /** The server's time when it last gave tokens to who is signed in. Null where nobody knows it. */
  serverTime(): string | null;
  /** Whether each thing that a sign-in leaves on the phone is there. Never what it is. */
  holdings(): Promise<Readonly<Record<'session' | 'device' | 'upload', boolean>>>;
}

interface Opened {
  readonly installId: string;
  readonly entries: Entries;
}

/** A token goes for a new one this long before its end, or at half its time if that comes later. */
const RENEW_BEFORE_SECONDS = 5 * 60;
/** The key store answers at once or not at all. Sending waits no longer for it. */
export const KEY_STORE_LIMIT_MS = 10_000;

const isNearlyOver = ({ givenAt, lastsSeconds }: SessionEntry, now: number): boolean => {
  if (givenAt === undefined || lastsSeconds === undefined) return false;
  const until = Math.max(lastsSeconds / 2, lastsSeconds - RENEW_BEFORE_SECONDS);
  // Of a clock that went back since, this says no. The server then refuses the token in its time.
  return now - givenAt >= until * 1000;
};

function inTime<T>(answer: Promise<T>): Promise<T> {
  return new Promise((done, fail) => {
    const timer = setTimeout(() => fail(new KeyStoreSilent()), KEY_STORE_LIMIT_MS);
    void answer.then(done, fail).finally(() => clearTimeout(timer));
  });
}

const NOBODY: AuthState = {
  stage: 'opening',
  memberId: null,
  device: null,
  mobile: null,
  asked: null,
};
const thisDevice = ({ deviceId, deviceCode }: DeviceEntry): ThisDevice => ({
  id: deviceId,
  code: deviceCode,
});

export function createAuth(parts: AuthParts): Auth {
  const { server, keys } = parts;
  const listeners = new Set<() => void>();
  const handlers = new Set<(signedIn: SignedIn) => Promise<void> | void>();
  let state = NOBODY;
  let opened: Opened | null = null;
  let session: (SessionEntry & { readonly memberId: string }) | null = null;
  // The earlier access tokens of the same member. Whoever comes back with one gets the newest;
  // a request of the member before is never repeated as someone else.
  const replaced = new Set<string>();
  let signingIn = false;
  let renewing: Promise<string | null> | null = null;
  /** The newest write of a session. Two at once could end in the wrong order. */
  let writing: Promise<void> = Promise.resolve();
  // An act whose answer was lost is repeated with its own key, so that it happens once.
  let asking: { mobile: string; key: string } | null = null;
  let verifying: { mobile: string; code: string; key: string } | null = null;

  function become(change: Partial<AuthState>): void {
    state = { ...state, ...change };
    listeners.forEach((listener) => listener());
  }

  function hold(memberId: string, tokens: SessionEntry): void {
    if (session?.memberId === memberId) replaced.add(session.accessToken);
    else replaced.clear();
    session = { memberId, ...tokens };
  }

  /** Tokens as they came, and when. */
  const tokensOf = (given: {
    access_token: string;
    refresh_token: string;
    access_expires_in: number;
    server_time: string;
  }): SessionEntry => ({
    accessToken: given.access_token,
    refreshToken: given.refresh_token,
    givenAt: parts.now(),
    lastsSeconds: given.access_expires_in,
    serverTime: given.server_time,
  });

  function keepSession(memberId: string, tokens: SessionEntry): Promise<void> {
    const write = () => here().entries.writeOf('session', memberId, tokens);
    writing = writing.then(write, write);
    return writing;
  }

  function here(): Opened {
    if (opened === null) throw new Error('The sign-in service is not open.');
    return opened;
  }

  async function installation(): Promise<string> {
    const isFirstRun = !parts.firstRun.isMarked();
    const known = isFirstRun ? null : await keys.get(INSTALL_ID);
    const installId = known ?? parts.newId();
    if (known === null) await keys.set(INSTALL_ID, installId);
    // Last: a stop before this makes one more new ID, and never brings old tokens back.
    if (isFirstRun) parts.firstRun.mark();
    return installId;
  }

  async function membersHere(entries: Entries): Promise<readonly string[]> {
    return (await entries.read('members.here'))?.memberIds ?? [];
  }

  /** What the phone holds for this number, of whoever signed in with it here before. */
  async function heldFor(mobile: string): Promise<(DeviceEntry & { memberId: string }) | null> {
    const { entries } = here();
    for (const memberId of await membersHere(entries)) {
      const device = await entries.readOf('device', memberId);
      if (device?.mobile === mobile) return { ...device, memberId };
    }
    return null;
  }

  async function signIn(mobile: string, code: string, key: string): Promise<void> {
    const { entries } = here();
    const held = await heldFor(mobile);
    const upload = held && (await entries.readOf('upload', held.memberId));
    const given = await server.send('post', '/v1/signin/otp/verify', {
      as: 'nobody',
      repeatKey: key,
      body: {
        mobile,
        code,
        language: parts.language(),
        has_upload_credential: upload !== null,
        platform: parts.phone.platform,
        os_version: parts.phone.osVersion,
        model: parts.phone.model,
        ...(held && {
          member_id: held.memberId,
          device_id: held.deviceId,
          device_code: held.deviceCode,
        }),
      },
    });

    const memberId = given.member_id;
    const others = (await membersHere(entries)).filter((one) => one !== memberId);
    // The newest first, so that a number that changed hands finds who has it now.
    await entries.write('members.here', { memberIds: [memberId, ...others] });
    const device = { deviceId: given.device_id, deviceCode: given.device_code, mobile };
    await entries.writeOf('device', memberId, device);
    if (given.upload_credential !== null) {
      await entries.writeOf('upload', memberId, { credential: given.upload_credential });
    }
    const tokens = tokensOf(given);
    await keepSession(memberId, tokens);
    for (const handler of handlers) {
      await handler({
        memberId,
        deviceId: given.device_id,
        deviceCode: given.device_code,
        firstOnThisPhone: given.first_on_this_phone,
      });
    }
    // Last: until everything is held, the member has not signed in.
    await entries.write('member.current', { memberId });
    hold(memberId, tokens);
    become({ memberId, device: thisDevice(device), mobile });
  }

  async function renewOnce(): Promise<string | null> {
    const used = session;
    if (used === null) return null;
    const given = await server.send('post', '/v1/signin/refresh', {
      as: 'nobody',
      body: { refresh_token: used.refreshToken },
    });
    // A sign-in brings tokens of its own. These are dropped, and the used one goes on working.
    if (signingIn || session !== used) return null;
    const next = tokensOf(given);
    // Kept before it is used. The old token works until then, so a stop here loses nothing.
    await inTime(keepSession(used.memberId, next));
    if (session !== used) return null;
    hold(used.memberId, next);
    return next.accessToken;
  }

  const renew = (refused: string): Promise<string | null> => {
    if (session === null) return Promise.resolve(null);
    if (session.accessToken !== refused) {
      return Promise.resolve(replaced.has(refused) ? session.accessToken : null);
    }
    renewing ??= renewOnce().finally(() => {
      renewing = null;
    });
    return renewing;
  };

  return {
    state: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    installId: () => here().installId,
    accessToken: (memberId = session?.memberId) =>
      session?.memberId === memberId ? (session?.accessToken ?? null) : null,

    async open() {
      become({ stage: 'opening' });
      try {
        const installId = await installation();
        const entries = openEntries(keys, installId);
        opened = { installId, entries };
        const memberId = (await entries.read('member.current'))?.memberId;
        const device = memberId === undefined ? null : await entries.readOf('device', memberId);
        // Written before the member was. Without it nobody could give a household its reference.
        if (memberId === undefined || device === null) {
          become({ ...NOBODY, stage: 'open' });
          return;
        }
        const tokens = await entries.readOf('session', memberId);
        if (tokens !== null) hold(memberId, tokens);
        become({
          stage: 'open',
          memberId,
          device: thisDevice(device),
          mobile: device.mobile,
        });
      } catch {
        become({ stage: 'failed' });
      }
    },

    async requestCode(mobile) {
      if (asking?.mobile !== mobile) asking = { mobile, key: parts.newId() };
      try {
        const sent = await server.send('post', '/v1/signin/otp/request', {
          as: 'nobody',
          repeatKey: asking.key,
          body: { mobile },
        });
        asking = null;
        become({
          asked: { mobile, nextCodeAt: parts.now() + sent.resend_after_seconds * 1000 },
        });
      } catch (error) {
        if (error instanceof ServerError) asking = null;
        throw error;
      }
    },

    async verifyCode(code) {
      const mobile = state.asked?.mobile;
      if (mobile === undefined) throw new Error('No code was asked for.');
      if (verifying?.mobile !== mobile || verifying.code !== code) {
        verifying = { mobile, code, key: parts.newId() };
      }
      signingIn = true;
      try {
        await signIn(mobile, code, verifying.key);
        verifying = null;
      } catch (error) {
        if (error instanceof ServerError) verifying = null;
        throw error;
      } finally {
        signingIn = false;
      }
    },

    renew,

    async renewIfDue(memberId = session?.memberId) {
      if (session === null || session.memberId !== memberId) return;
      if (!isNearlyOver(session, parts.now())) return;
      try {
        await renew(session.accessToken);
      } catch (error) {
        // Without an answer the token that there is still has a few minutes.
        if (error instanceof ServerError && (error.status === 401 || error.status === 403)) {
          throw error;
        }
      }
    },

    serverTime: () => session?.serverTime ?? null,

    onSignedIn(handler) {
      handlers.add(handler);
      return () => handlers.delete(handler);
    },

    async uploadCredential(memberId) {
      return (await inTime(here().entries.readOf('upload', memberId)))?.credential ?? null;
    },

    async holdings() {
      const { entries } = here();
      const { memberId } = state;
      const holds = async (name: 'session' | 'device' | 'upload') =>
        memberId !== null && (await entries.readOf(name, memberId)) !== null;
      return {
        session: await holds('session'),
        device: await holds('device'),
        upload: await holds('upload'),
      };
    },
  };
}
