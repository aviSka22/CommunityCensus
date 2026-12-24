/** The programs of `tools/phone` with a phone and a server that are played, for their tests. */
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
} from 'node:fs';
import { createServer, type AddressInfo, type Server as Listener } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const portOf = (listener: Listener) => (listener.address() as AddressInfo).port;
export async function listening(listener: Listener): Promise<Listener> {
  await once(listener.listen(0, '127.0.0.1'), 'listening');
  return listener;
}
/** Two ports that nothing listens on. */
export async function freePorts(): Promise<[number, number]> {
  const [one, two] = [await listening(createServer()), await listening(createServer())];
  const ports: [number, number] = [portOf(one), portOf(two)];
  await Promise.all([one, two].map((listener) => once(listener.close(), 'close')));
  return ports;
}

type Settings = Readonly<Record<string, string>>;

/** A new phone and a new server for each test that follows. Called once in a `describe`. */
export function playedPhone() {
  let folder = '';
  let ports: [number, number];
  beforeEach(async () => {
    folder = mkdtempSync(path.join(tmpdir(), 'sync-'));
    mkdirSync(path.join(folder, 'server'));
    mkdirSync(path.join(folder, 'bin'));
    // One of the driver's tools calls it by this name.
    symlinkSync(path.join(__dirname, 'fake-adb.mjs'), path.join(folder, 'bin', 'adb'));
    chmodSync(path.join(folder, 'bin', 'adb'), 0o755);
    ports = await freePorts();
  });
  afterEach(() => rmSync(folder, { recursive: true }));

  function start(tool: string, given: readonly string[], fault: string, more: Settings) {
    const phone = path.join(folder, 'phone');
    const summary = path.join(folder, 'summary');
    const done = spawnSync(path.resolve(__dirname, '../../../../tools/phone', tool), given, {
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${path.join(folder, 'bin')}:${process.env['PATH']}`,
        MAESTRO: path.join(__dirname, 'fake-maestro.mjs'),
        JOB_SERVER: path.join(__dirname, 'fake-server.mjs'),
        XCRUN: path.join(__dirname, 'fake-xcrun.mjs'),
        FAKE_PHONE: phone,
        FAKE_FAULT: fault,
        SYNC_RELAY_PORT: `${ports[0]}`,
        JOB_SERVER_PORT: `${ports[1]}`,
        SYNC_KILLS: '9',
        KILL_SEED: '9',
        // The played app answers in milliseconds.
        SYNC_SLOW_MS: '5',
        SYNC_ANSWER_HELD_MS: '1500',
        SYNC_QUIET_MS: '100',
        // On a busy machine it needs more than a second for the receipts of a batch.
        SYNC_SENT_MS: '2500',
        SYNC_PATIENCE_MS: '20000',
        GITHUB_STEP_SUMMARY: summary,
        ...more,
      },
    });
    const read = (file: string) => (existsSync(file) ? readFileSync(file, 'utf8') : '');
    return { ...done, told: read(`${phone}.told`).trim().split('\n'), summary: read(summary) };
  }
  function run(flows: readonly string[], fault = '', more: Settings = {}) {
    const folders = ['server', 'out'].map((name) => path.join(folder, name));
    return start('sync-flows', ['org.example.app', ...folders, ...flows], fault, more);
  }
  return {
    start,
    run,
    /** What a test finds in its folder: `out`, with what the driver keeps, and the rest. */
    pathOf: (...names: readonly string[]) => path.join(folder, ...names),
    relayPort: () => ports[0],
  };
}
