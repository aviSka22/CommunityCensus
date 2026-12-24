/** @jest-environment node */
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { connect, createServer, type AddressInfo, type Server as Listener } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';

import {
  fateOf,
  mustAccountFor,
  mustAllBeSent,
  readOnPhone,
  type Both,
  type OnPhone,
} from './holdings';
import { AT_ONCE, startRelay, type Relay } from './relay';
import type { Held } from './server';

const portOf = (listener: Listener) => (listener.address() as AddressInfo).port;
async function listening(listener: Listener): Promise<Listener> {
  await once(listener.listen(0, '127.0.0.1'), 'listening');
  return listener;
}
/** Two ports that nothing listens on. */
async function freePorts(): Promise<[number, number]> {
  const [one, two] = [await listening(createServer()), await listening(createServer())];
  const ports: [number, number] = [portOf(one), portOf(two)];
  await Promise.all([one, two].map((listener) => once(listener.close(), 'close')));
  return ports;
}

describe('the road between the phone and the server', () => {
  let relay: Relay;
  let server: Listener;
  let address = 0;
  let heard = '';
  beforeEach(async () => {
    heard = '';
    server = await listening(
      createServer((phone) => {
        phone.on('error', () => undefined);
        phone.on('data', (bytes) => {
          heard += `${bytes}`;
          phone.write(`answer to ${bytes}`);
        });
      }),
    );
    [address] = await freePorts();
    relay = await startRelay(address, portOf(server));
  });
  afterEach(async () => {
    await relay.stop();
    server.close();
  });

  /** Says one thing, and gives what came back until the connection was over. */
  async function say(what: string, patience: number): Promise<string> {
    const phone = connect(address, '127.0.0.1');
    let answer = '';
    phone.on('error', () => undefined).on('data', (bytes) => (answer += `${bytes}`));
    phone.write(what);
    await Promise.race([once(phone, 'close'), pause(patience)]);
    phone.destroy();
    return answer;
  }

  it('is shut at first, then carries both ways, and counts who went through', async () => {
    expect(await say('one', 2_000)).toBe('');
    expect(await relay.passed()).toBe(0);
    await relay.open(AT_ONCE);
    expect(await say('two', 200)).toBe('answer to two');
    await relay.shut();
    expect(await say('three', 2_000)).toBe('');
    expect(heard).toBe('two');
    expect(await relay.passed()).toBe(1);
  });

  it('brings what a phone had sent before it died, also when it is shut meanwhile', async () => {
    await relay.open({ up: 100, down: 100 });
    const said = say('a batch', 20);
    await pause(10);
    await relay.shut();
    expect(await said).toBe('');
    expect(heard).toBe('');
    await pause(200);
    expect(heard).toBe('a batch');
  });

  it('loses the answer that is on its way when it is cut', async () => {
    await relay.open({ up: 0, down: 200 });
    const said = say('a batch', 2_000);
    while (heard === '') await pause(5);
    await relay.cut();
    expect(await said).toBe('');
    expect(heard).toBe('a batch');
  });

  it('is quiet once nothing has come for so long, and a refused try is something', async () => {
    const began = performance.now();
    const quiet = relay.quiet(150);
    await pause(100);
    await say('refused', 100);
    await quiet;
    expect(performance.now() - began).toBeGreaterThan(245);
  });
});

describe('whether every household is accounted for', () => {
  const right: OnPhone = {
    all: 60,
    saved: 25,
    received: 35,
    verified: '60 of 60',
    drafts: 'none',
  };
  const held: Held = { stored: 47, held: 0, problems: [] };
  const both = (phone: Partial<OnPhone> = {}, server: Partial<Held> = {}): Both => ({
    phone: { ...right, ...phone },
    server: { ...held, ...server },
  });

  it('is read from the lines of one whole reading', () => {
    const lines = [
      'store 60 60 none',
      'check records-all 60',
      'check records-saved 25',
      'check records-received 35',
      'check records-held 0',
      'check records-verified 60 of 60',
      'check timings-open 300 ms',
    ].map((line) => line.split(' '));
    const last = ['check', 'records-drafts', 'none'];
    const read = readOnPhone();
    expect(read(last)).toBeNull();
    expect(lines.map(read)).toEqual(lines.map(() => null));
    expect(read(last)).toEqual(right);
  });

  it('holds while a part is sent, and also where the phone does not know of it yet', () => {
    // Seven were there before this phone began.
    expect(() => mustAccountFor(60, 7, both())).not.toThrow();
    expect(() => mustAccountFor(60, 12, both())).not.toThrow();
  });

  it.each<[string, Partial<OnPhone>, Partial<Held>, number]>([
    ['59 households on the phone, not 60', { all: 59, saved: 24, verified: '59 of 59' }, {}, 0],
    ['61 households on the phone, not 60', { all: 61, saved: 26, verified: '61 of 61' }, {}, 0],
    ['24 wait and 35 are received, of 60', { saved: 24 }, {}, 0],
    ['59 of 60 have the bytes that were saved', { verified: '59 of 60' }, {}, 0],
    ['35 received on the phone, 34 on the server', {}, {}, 13],
    ['61 on the server, and only 60 were entered', {}, { stored: 61 }, 0],
    ['1 are held', {}, { held: 1 }, 0],
    ['an unfinished form at review', { drafts: 'review' }, {}, 0],
    ['x stands 2 times in receipts', {}, { problems: ['x stands 2 times in receipts'] }, 0],
  ])('does not hold: %s', (said, phone, server, before) => {
    expect(() => mustAccountFor(60, before, both(phone, server))).toThrow(new Error(said));
  });

  it('is all sent only when nothing waits and the server has every one', () => {
    const sent = { saved: 0, received: 60 };
    expect(() => mustAllBeSent(60, 0, both(sent, { stored: 60 }))).not.toThrow();
    expect(() => mustAllBeSent(60, 0, both())).toThrow('25 of 60 still wait, and 47 are');
    expect(() => mustAllBeSent(60, 0, both({}, { stored: 60 }))).toThrow('25 of 60 still wait');
  });

  it('tells what a kill has left by what moved', () => {
    expect(fateOf(both(), both())).toBe('unchanged');
    expect(fateOf(both(), both({}, { stored: 50 }))).toBe('unanswered');
    expect(fateOf(both(), both({ saved: 24, received: 36 }))).toBe('partly');
    expect(fateOf(both(), both({ saved: 0, received: 60 }, { stored: 60 }))).toBeNull();
  });
});

describe('the driver, with a phone and a server that are played', () => {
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

  type Settings = Readonly<Record<string, string>>;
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

  it('goes through all of them, and tells what it found', () => {
    const { status, told, summary, stderr, stdout } = run([]);
    expect(stderr).toBe('');
    const [endToEnd = '', kills = '', lost = '', home = '', ...rest] = summary.split('\n');
    expect(endToEnd).toMatch(
      /^- phase1-end-to-end: 20 of 20 households saved without a network, .* \(\d+ s\)$/,
    );
    expect(kills).toMatch(
      /^- kill-during-upload: 9 kills .* \(seed 9\): .* 0 lost, 0 doubled, and all sent at the end/,
    );
    expect(lost).toMatch(/^- network-lost-during-upload: 20 households stored by the server while/);
    expect(home).toMatch(
      /^- home-count: what Home counts .* 4 of 4; the server holds each of the 3/,
    );
    expect(rest).toEqual(['']);
    expect(status).toBe(0);
    // The app is ended, then the phone goes off, and after it the road is made anew.
    const restart = told.indexOf('reboot');
    expect(told.slice(0, restart)).toContain('am force-stop org.example.app');
    expect(told.slice(restart)).toContain('reverse tcp:8443');
    expect(told.slice(restart)).toContain('maestro holds 20 20 0');
    expect(told).toContain('maestro holds 20 0 20');
    expect(told.at(-1)).toBe('cmd connectivity airplane-mode disable');
    // One fresh install for the first three, and one for what Home counts from nothing. No code
    // stands in a file or a log.
    expect(told.filter((line) => line === 'maestro fresh')).toHaveLength(2);
    const files = readdirSync(path.join(folder, 'out')).filter((name) => name.endsWith('.yaml'));
    const kept = files.map((name) => readFileSync(path.join(folder, 'out', name), 'utf8'));
    expect(`${kept.join('')}${stdout}`).not.toContain('000011');
  }, 120_000);

  it.each<[string, string, RegExp]>([
    ['phase1-end-to-end', 'loses one at the restart', /FAILED: holds failed/],
    ['phase1-end-to-end', 'forgets one', /FAILED: not within 2 s: all twenty are on the server/],
    ['phase1-end-to-end', 'the button is dead', /FAILED: not within 2 s: Sync now has asked/],
    ['phase1-end-to-end', 'stored twice', /FAILED: the server: 20 stored, 0 held; .* 2 times in/],
    ['phase1-end-to-end', 'held for a leader', /FAILED: the server: 20 stored, 1 held; /],
    ['kill-during-upload', 'nothing shows', /FAILED: self-check did not show/],
    ['kill-during-upload', 'loses one at a kill', /FAILED: kill 3 of seed 9: 99 households on the/],
    ['kill-during-upload', 'a byte changes', /FAILED: kill 3 of seed 9: 99 of 100 have the bytes/],
    // At which kill it is found, and after how many receipts, hangs on how busy this machine is.
    [
      'kill-during-upload',
      'forgets one',
      /FAILED: (?:kill \d+ of seed 9: )?(\d+) received on the phone, (?!\1 )\d+ on the server/,
    ],
    ['kill-during-upload', 'stored twice', /FAILED: kill \d+ of seed 9: .* stands 2 times in/],
    ['kill-during-upload', 'dies early', /FAILED: seed 9: no kill fell between the storing and/],
    ['kill-during-upload', 'the button is dead', /FAILED: only 0 of 18 kills fell while the app/],
    ['kill-during-upload', 'leaves some behind', /FAILED: \d+ of \d+ still wait, and \d+ are on/],
    ['network-lost-during-upload', 'believes without an answer', /FAILED: 20 counted as sent wi/],
    ['network-lost-during-upload', 'the button is dead', /FAILED: not within 2 s: the server has/],
    ['home-count', 'Home counts one too few', /FAILED: filled, save, .*counts failed/],
    ['home-count', 'offers no change', /FAILED: change-saved, counts failed/],
    ['home-count', 'the button is dead', /FAILED: not within 2 s: all three are on the server/],
  ])(
    '%s fails with: %s',
    (name, fault, says) => {
      const { status, summary, told } = run([name], fault, { SYNC_PATIENCE_MS: '2000' });
      expect(summary).toMatch(says);
      expect(status).toBe(1);
      expect(existsSync(path.join(folder, 'out', `${name}.png`))).toBe(true);
      expect(told.at(-1)).toBe('cmd connectivity airplane-mode disable');
    },
    120_000,
  );

  it('sends the same address again when the first went astray, and tells of it', () => {
    const fault = 'an address goes astray';
    const { status, summary, stdout, told } = run(['network-lost-during-upload'], fault, {
      // Half of it is waited for the address that was lost.
      SYNC_PATIENCE_MS: '6000',
    });
    // It is the address that also enters the households, and they are entered once.
    expect(summary).toMatch(/^- network-lost-during-upload: 20 households stored by the server/);
    expect(status).toBe(0);
    const pages = told.filter((line) => line.includes('://self-check'));
    expect(pages[0]).toContain('do=enter-households&n=');
    expect(pages[1]).toBe(pages[0]);
    expect(new Set(pages).size).toBe(pages.length - 1);
    const [, link] = /'(.*)'/.exec(`${pages[0]}`) ?? [];
    expect(stdout).toMatch(/\n1 of \d+ addresses were sent twice.*\n/);
    expect(stdout).toContain(`\n- ${link}\n`);
  }, 120_000);

  it('goes on after one that failed, with a member and an app of its own', () => {
    const names = ['kill-during-upload', 'network-lost-during-upload'];
    const { status, summary, told } = run(names, 'loses one at a kill');
    expect(summary).toMatch(/- kill-during-upload: FAILED.*\n- network-lost-during-upload: 20 /);
    expect(told.filter((line) => line === 'maestro fresh')).toHaveLength(2);
    expect(status).toBe(1);
  }, 120_000);

  it('goes from end to end on an iPhone, which has no aeroplane mode', () => {
    const iPhone = { FAKE_IPHONE: `${ports[0]}` };
    const { status, summary, told, stderr } = run(['--iphone', 'iPhone 17'], '', iPhone);
    expect(stderr).toBe('');
    expect(summary).toMatch(/^- phase1-end-to-end: 20 of 20 .*\n$/);
    expect(status).toBe(0);
    expect(told.filter((line) => line.startsWith('simctl'))).toEqual([
      'simctl terminate iPhone 17 org.example.app',
      'simctl shutdown iPhone 17',
      'simctl boot iPhone 17',
      'simctl bootstatus iPhone 17 -b',
      `simctl keychain iPhone 17 add-root-cert ${path.join(folder, 'server/authority.pem')}`,
    ]);
    expect(run(['--iphone', 'iPhone 17', 'kill-during-upload'], '', iPhone).status).toBe(2);
    expect(run(['place']).status).toBe(2);
  }, 120_000);

  /** The build of `phase-1` as GitHub gives it: with its checksums, unless `not` says otherwise. */
  function tryKept(not: 'made' | 'whole' | 'answered' | '' = '') {
    const github = `#!/usr/bin/env bash
      case "$1 $NOT" in
        "api made") echo 'gh: Not Found (HTTP 404)' >&2; exit 1 ;;
        "api answered") echo 'gh: Bad Gateway (HTTP 502)' >&2; exit 1 ;;
        release*) mkdir "$5"; cd "$5"; echo app >"$3.apk"; sha256sum "$3.apk" >SHA256SUMS ;;&
        "release whole") echo more >>"$3.apk" ;;
      esac`;
    writeFileSync(path.join(folder, 'bin', 'gh'), github, { mode: 0o755 });
    return start('kept-build', ['phase-1', path.join(folder, 'kept')], '', { NOT: not });
  }

  it('tries a kept build with a server that has the published keys', () => {
    const { status, told, summary, stderr } = tryKept();
    expect(stderr).toBe('');
    expect(summary).toMatch(/^- phase1-end-to-end: 20 of 20 .*\n$/);
    expect(status).toBe(0);
    expect(readFileSync(path.join(folder, 'kept/server/authority'), 'utf8')).toBe('kept');
    const [first, second] = told;
    expect([first, second]).toEqual([
      'uninstall org.example.communitycensus.preview',
      'install phase-1.apk',
    ]);
  }, 120_000);

  it('tries no kept build that is not whole, and says when there is none', () => {
    const spoilt = tryKept('whole');
    expect([spoilt.status, spoilt.told]).toEqual([1, ['']]);
    expect(spoilt.stdout).toContain('phase-1.apk: FAILED');
    const none = tryKept('made');
    expect([none.status, none.told]).toEqual([0, ['']]);
    expect(none.summary).toBe('- There is no build phase-1 to try yet.\n');
    expect(tryKept('answered').stderr).toContain('HTTP 502');
    expect(tryKept('answered').status).toBe(1);
  });
});
