import type { Client } from '@/network/client';
import { ServerError } from '@/network/errors';
import { createAuth } from '@/services/auth/auth';

export type Sent = { route: string; repeatKey?: string; body: Record<string, unknown> };
export type Reply = object | Error;

export const refusal = (status: number, code: string) =>
  new ServerError(status, { code, message: { kn: 'ಇಲ್ಲ.', en: 'No.' } });

/** A phone: its key store and its files outlive the app, and an app can be installed again. */
export class Phone {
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
      now: () => Date.now(),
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
