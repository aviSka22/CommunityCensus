/**
 * The server's nightly copy, the loss of its database, and the way back, by the commands that an
 * operator has. Only the restore itself is the tests' own (`../restore`), until S44 brings one.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

import { bringBack } from './stack';

const ROOT = join(import.meta.dirname, '../../..');
const LONGEST_JOB_MS = 60_000;

/** One copy, as the command that makes it tells. */
export interface Copy {
  readonly run: string;
  readonly manifest: string;
  readonly ledger_epoch: number;
  readonly highest_ledger_no: number;
}

/** What `raise-epoch` tells. The phones hear the same, signed, without the reason. */
export interface Raised {
  readonly ledger_epoch: number;
  readonly floor: number;
  /** Why the floor lies below the end of the copy, if it does. */
  readonly why_lower?: string;
}

/** What `ops/reconcile/run` tells, as far as a test looks at it. */
export interface Reconciled {
  readonly result: string;
  readonly ledger_epoch: number;
  readonly totals: Readonly<Record<string, number>>;
}

/** What a command prints. Its log goes to that of the tests. */
const told = (command: string, words: readonly string[]): string =>
  execFileSync(command, words, {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
const compose = (...words: string[]) =>
  told('docker', ['compose', '--progress', 'quiet', ...words]);

/** One statement in the server's database, and the one value that it gives. */
export const inDatabase = (statement: string): string =>
  compose(
    ...['exec', '-T', 'db', 'psql', '--username', 'postgres', '--dbname', 'census', '--quiet'],
    ...['--no-align', '--tuples-only', '--set', 'ON_ERROR_STOP=1', '--command', statement],
  ).trim();

/** A command of the technical team inside a program that runs, without its log. */
export const inside = (service: 'api' | 'worker', ...words: string[]): string =>
  compose('exec', '-T', '--env', 'OPERATOR_ID=synthetic', service, ...words).trim();

/** Made, encrypted, stored, read back and compared, as every night. */
export const nightlyCopy = (): Copy =>
  JSON.parse(inside('worker', 'entry', 'ops', 'backup', 'nightly-copy')) as Copy;

/**
 * The worker looks every quarter of an hour whether a copy gives a new marker. Here it looks at
 * once. Gives the code of what kept it from one, or null.
 */
export async function lookForMarker(): Promise<string | null> {
  const id = inDatabase("INSERT INTO job (kind) VALUES ('sync.publish_marker') RETURNING id");
  for (const until = Date.now() + LONGEST_JOB_MS; Date.now() < until; await wait(500)) {
    const [state, error] = inDatabase(
      `SELECT state, last_error_code FROM job WHERE id = ${id}`,
    ).split('|');
    if (state === 'done') return null;
    if (error) return error;
  }
  throw new Error('The worker did not look for a marker.');
}

/** What a restore check of this copy leaves: that it passed, or the step at which it failed. */
export const restoreCheck = ({ manifest }: Copy, failedAt?: string) =>
  void inDatabase(
    `INSERT INTO backup_run
       (id, kind, environment, started_at, finished_at, result, manifest_key, detail)
     SELECT gen_random_uuid(), 'restore_verify', environment, now(), now(),
       '${failedAt === undefined ? 'verified' : 'failed'}', '${manifest}',
       '${failedAt === undefined ? '{}' : `{"step": "${failedAt}", "code": "synthetic"}`}'
     FROM backup_run LIMIT 1`,
  );

/** `../restore` in the server's own image, which has the programs and reaches the store. */
function inOwnImage(...words: string[]): void {
  const image = told('docker', [
    ...['inspect', '--format', '{{.Image}}', compose('ps', '--all', '--quiet', 'worker').trim()],
  ]).trim();
  const folder = mkdtempSync(join(tmpdir(), 'copy-'));
  try {
    execFileSync(
      'docker',
      [
        ...['compose', '--progress', 'quiet', 'run', '--rm', '--no-deps', '-T'],
        // The files are this user's, and the program may read and write no others.
        ...['--user', `${process.getuid?.()}:${process.getgid?.()}`],
        ...['--volume', `${process.env['CENSUS_SETTINGS']}/backup.key:/key:ro`],
        ...['--volume', `${folder}:/work`, '--env', 'PGPASSWORD'],
        ...['--entrypoint', 'python', 'worker', '-', ...words],
      ],
      {
        env: {
          ...process.env,
          CENSUS_IMAGE: image,
          PGPASSWORD: new URL(process.env['DATABASE_URL_ADMIN'] ?? '').password,
        },
        input: readFileSync(join(import.meta.dirname, '../restore')),
        stdio: ['pipe', 'inherit', 'inherit'],
      },
    );
  } finally {
    rmSync(folder, { recursive: true });
  }
}

/** Nothing answers any more, and nothing writes. */
export const shut = () => void compose('stop', 'api', 'worker');

export async function reopen(): Promise<void> {
  compose('start', 'worker');
  await bringBack();
}

/** The database is lost, and what this copy holds takes its place. The server stays shut. */
export function restoreFrom({ manifest }: Copy): void {
  shut();
  inOwnImage('from', manifest);
}

/** The server as it was before the first restore, for the tests that come after these. */
export async function undoRestores(): Promise<void> {
  shut();
  inOwnImage('undo');
  await reopen();
}

/** What an operator writes down after a restore, before anything else. */
export const recordRestore = ({ manifest }: Copy): { readonly run: string } =>
  JSON.parse(told('ops/sync/record-restore', ['--manifest', manifest])) as { run: string };

const raising = (restore: string) =>
  ['--restore', restore, '--reason', 'restored_from_copy'] as const;

/** The first thing that is written to a restored ledger. */
export const raiseEpoch = (restore: { readonly run: string }): Raised =>
  JSON.parse(told('ops/sync/raise-epoch', raising(restore.run))) as Raised;

/** Why the epoch cannot be raised, as the operator reads it. */
export function refusalToRaise(restore: { readonly run: string }): string {
  const { status, stderr } = spawnSync('ops/sync/raise-epoch', raising(restore.run), {
    cwd: ROOT,
    encoding: 'utf8',
  });
  if (status === 0) throw new Error('The epoch was raised.');
  return stderr;
}

/** The comparison of every night, now. */
export function reconcile(): Reconciled {
  const { status, stdout, stderr } = spawnSync('ops/reconcile/run', {
    cwd: ROOT,
    encoding: 'utf8',
  });
  if (status !== 0 && status !== 1) throw new Error(stderr);
  return JSON.parse(stdout) as Reconciled;
}
