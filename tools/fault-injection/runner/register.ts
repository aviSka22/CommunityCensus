/** The register's side: `compare`, which is started with the first question and stays. */
import { spawn, type ChildProcess } from 'node:child_process';
import type { Socket } from 'node:net';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

import type { Receipt } from '@/services/record-store/types';

const ROOT = join(import.meta.dirname, '../../..');

/** What a phone keeps after a sign-in. */
export interface PhoneEntry {
  readonly member_id: string;
  readonly device_id: string;
  readonly device_code: string;
  readonly mobile: string;
  readonly access_token: string;
  readonly access_expires_in: number;
  readonly refresh_token: string;
  /** Null for a member who was signed in on this phone before: it has theirs. */
  readonly upload_credential: string | null;
  readonly server_time: string;
}

/** What happens to a member: by a leader, by somebody else's sign-in, or only by time. */
export type Change = 'switched_off' | 'frozen' | 'active' | 'session_run_out' | 'session_over';

/** A record as it stands on the phone. */
export interface OnPhone {
  readonly id: string;
  readonly state: string;
  readonly hold_reason: string | null;
  /** The hash of each revision, by its number. */
  readonly revisions: Readonly<Record<string, string>>;
  readonly receipt: Receipt | null;
}

export interface Compared {
  /** How many records of this phone the server holds. */
  readonly stored: number;
  readonly problems: readonly string[];
}

/** A row of the register, by the names of its columns. */
export type RegisterRow = Readonly<Record<string, unknown>>;

type Waiting = { resolve: (line: string) => void; reject: (error: Error) => void };

let running: ChildProcess | null = null;
const waiting: Waiting[] = [];

function start(): ChildProcess {
  const child = spawn(
    'uv',
    ['run', '--locked', '--quiet', '--project', join(ROOT, 'server'), 'python', 'compare'],
    {
      cwd: join(ROOT, 'tools/fault-injection'),
      env: { ...process.env, PYTHONPATH: join(ROOT, 'server') },
      stdio: ['pipe', 'pipe', 'inherit'],
    },
  );
  // One line for each question, in their order.
  createInterface({ input: child.stdout }).on('line', (line) => {
    waiting.shift()?.resolve(line);
    if (waiting.length === 0) keepTestsAlive(child, false);
  });
  child.once('close', (code) => {
    running = null;
    const ended = new Error(`compare ended with ${code}`);
    waiting.splice(0).forEach(({ reject }) => reject(ended));
  });
  return child;
}

/** Only an open question keeps the tests from ending. `compare` ends with them. */
function keepTestsAlive(child: ChildProcess, isAsked: boolean): void {
  for (const one of [child, child.stdin as Socket, child.stdout as Socket]) {
    if (isAsked) one.ref();
    else one.unref();
  }
}

async function ask<T>(question: Readonly<Record<string, unknown>>): Promise<T> {
  const child = (running ??= start());
  keepTestsAlive(child, true);
  const line = await new Promise<string>((resolve, reject) => {
    waiting.push({ resolve, reject });
    child.stdin?.write(`${JSON.stringify(question)}\n`);
  });
  return JSON.parse(line) as T;
}

export const register = {
  /** Signs a member in on this phone: a new one, or one who is known and signs in again. */
  signIn: (installId: string, known?: { readonly member_id: string; readonly mobile: string }) =>
    ask<PhoneEntry>({ ask: 'phone', install_id: installId, ...known }),
  change: (memberId: string, to: Change) => ask<object>({ ask: to, member_id: memberId }),
  /** What came on the upload credential alone is let into the counts, as after a sign-in (S26). */
  release: (recordId: string) => ask<{ released: number }>({ ask: 'release', record_id: recordId }),
  /** Two more versions of the form, both of which have started. The second is withdrawn again. */
  addForms: () => ask<{ in_use: number; withdrawn: number }>({ ask: 'forms' }),
  /**
   * The server stops in the middle of this phone's batch until `letGo`: so many records are
   * stored, and the next one waits for the ledger.
   */
  holdLedger: (deviceId: string) =>
    ask<{ stored: number }>({ ask: 'hold_ledger', device_id: deviceId }),
  letGo: () => ask<object>({ ask: 'let_go' }),
  compare: (deviceId: string, records: readonly OnPhone[]) =>
    ask<Compared>({ ask: 'compare', device_id: deviceId, records }),
  /** One household as it stands in the register, and its people in their order. */
  household: (recordId: string) =>
    ask<{ household: RegisterRow; persons: readonly RegisterRow[] }>({
      ask: 'household',
      record_id: recordId,
    }),
  /** The whole ledger and the bytes of every record. */
  verify: () => ask<{ broken_at: number | null; wrong: readonly number[] }>({ ask: 'verify' }),
};
