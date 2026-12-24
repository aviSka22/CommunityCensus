/**
 * The server that the tests talk to: ops/compose/stack, started with FAULT_SWITCHES_ENABLED=true.
 * tools/fixtures/record names another one in the same three settings.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

import { throughNetwork } from '../transport-faults';

const setting = (name: string): string => {
  const given = process.env[name];
  if (given === undefined)
    throw new Error(`${name} is missing. Start with tools/fault-injection/run.`);
  return given;
};
const inFolder = (name: string) => readFileSync(join(setting('CENSUS_SETTINGS'), name), 'utf8');
const [host = '', port = ''] = setting('CENSUS_ADDRESS').split(':');

/** The public half of a key for receipts, as tools/keys/receipt-keypair prints it. */
export interface ReceiptKey {
  readonly key_id: string;
  readonly public_key: string;
}

/** The name in its certificate. */
const NAME = process.env['CENSUS_NAME'] ?? 'api.example.org';
export const STACK = {
  url: `https://${NAME}`,
  at: { host, port: Number(port), ca: inFolder('authority.pem'), servername: NAME },
  /** Of the key that signs its receipts. */
  receiptKey: JSON.parse(inFolder('receipt-public.json')) as ReceiptKey,
};

/** As server/app/modules/sync/faults.py takes them. */
export interface Switch {
  readonly name:
    | 'fail_before_commit'
    | 'drop_reply_after_commit'
    | 'delay'
    | 'busy'
    | 'http_500'
    | 'corrupt_signature'
    | 'wrong_receipt_hash'
    | 'wrong_receipt_id'
    | 'unknown_key'
    | 'old_epoch'
    | 'cut_after_answers'
    | 'item_try_later'
    | 'server_time_offset_days';
  readonly count: number;
  readonly device_code?: string;
  readonly after_answers?: number;
  readonly delay_ms?: number;
  readonly record_ids?: readonly string[];
  readonly reason?: 'busy' | 'hash_mismatch' | 'sign_in' | 'too_large';
  readonly days?: number;
}

const direct = throughNetwork(STACK.at);

/** From now on the server fails in these ways and in no other. */
export async function failWith(switches: readonly Switch[]): Promise<void> {
  const { status } = await direct(`${STACK.url}/v1/test/faults`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ switches }),
  });
  if (status !== 204) throw new Error(`The switches were answered with ${status}.`);
}

const ofEach = new Map<string, readonly Omit<Switch, 'device_code'>[]>();
let asked: Promise<void> = Promise.resolve();
/**
 * The same for one of several phones at once, and only with counts that are never used up: each
 * time all the switches of all phones are set anew.
 */
export function failFor(
  deviceCode: string,
  switches: readonly Omit<Switch, 'device_code'>[],
): Promise<void> {
  ofEach.set(deviceCode, switches);
  const all = () =>
    [...ofEach].flatMap(([device_code, those]) => those.map((one) => ({ ...one, device_code })));
  asked = asked.then(() => failWith(all()));
  return asked;
}

const compose = (...words: string[]) =>
  execFileSync('docker', ['compose', '--progress', 'quiet', ...words], { stdio: 'inherit' });

/** The server ends: in order, or as when its machine fails. Nothing answers until it is back. */
export const takeAway = (how: 'stop' | 'kill') => compose(how, 'api');

export async function bringBack(): Promise<void> {
  compose('start', 'api');
  for (let tries = 0; tries < 120; tries += 1) {
    const answer = await direct(`${STACK.url}/v1/health/ready`).catch(() => null);
    if (answer?.status === 200) return;
    await wait(500);
  }
  tellWhereItStands();
  throw new Error('The server did not come back within a minute.');
}

/** All that the server has written since it was made, also before it was taken away. */
export const serverLog = (): string =>
  execFileSync('docker', ['compose', 'logs', '--no-color', 'api'], {
    ...{ encoding: 'utf8', maxBuffer: 1e9 },
  });

/** For the log of the run, which is all that is left when the stack is gone. */
function tellWhereItStands(): void {
  compose('ps', '--all');
  const id = execFileSync('docker', ['compose', 'ps', '--all', '--quiet', 'api'], {
    encoding: 'utf8',
  }).trim();
  const facts = '{{json .State}} restarts {{.RestartCount}} {{json .NetworkSettings.Ports}}';
  execFileSync('docker', ['inspect', '--format', facts, id], { stdio: 'inherit' });
  compose('logs', '--no-color', '--timestamps', '--tail', '30', 'api');
}
