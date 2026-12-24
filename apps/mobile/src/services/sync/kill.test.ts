/** @jest-environment node */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as wait } from 'node:timers/promises';

import { ANNA, openStoreOn, rowsOf, saveAny } from '@/services/record-store/testing';
import { PhoneFolder } from '@/storage/node/phone';

import { toBase64 } from './base64';
import { BATCH } from './batching';
import type { Given } from './send-until-killed';
import type { Run } from './sender';
import { FakeServer } from './testing';

const KILLS = 40;
const AT_ONCE = 4;
/** Three batches, so that a kill also finds a run between two of them. */
const HOUSEHOLDS = 45;
const BATCHES = 3;
/** One batch takes about as long, from its request to its last receipt. */
const LONGEST_WAIT_MS = 120;

const APP = join(__dirname, '../../..');
const ARGUMENTS = [
  // Node says of each start that it had to find out for itself that the file is a module.
  '--disable-warning=MODULE_TYPELESS_PACKAGE_JSON',
  '--import',
  join(APP, 'src/storage/node/typescript.mjs'),
  join(__dirname, 'send-until-killed.ts'),
];

/** The stand-in server, at an address of this computer. */
async function listening(server: FakeServer) {
  const http = createServer((request, response) => {
    void (async () => {
      const parts: Buffer[] = [];
      for await (const part of request) parts.push(part as Buffer);
      const headers = request.headers as Record<string, string>;
      const answer = await server.fetch(request.url, { headers, body: `${Buffer.concat(parts)}` });
      response.writeHead(answer.status).end(await answer.text());
      // The phone is gone: there is nobody to answer.
    })().catch(() => response.destroy());
  });
  await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
  const { port } = http.address() as AddressInfo;
  return { address: `http://127.0.0.1:${port}`, close: () => http.close() };
}

/** One phone, its server, and the app that is started on it again and again. */
async function phoneAndServer() {
  const phone = new PhoneFolder();
  const server = new FakeServer();
  server.sessions.set(`cca_${ANNA}`, ANNA);
  const { address, close } = await listening(server);

  async function save(): Promise<void> {
    const { store, member } = await openStoreOn(phone);
    for (let one = 0; one < HOUSEHOLDS; one += 1) await saveAny(store);
    await member.database.close();
  }
  /**
   * Runs the app until it has sent everything, and gives how that went; or kills it during the
   * batch that follows so many others, and gives null.
   */
  async function run(batches = Infinity): Promise<Run | null> {
    const given: Given = {
      keys: Object.fromEntries(phone.keys),
      server: address,
      receiptKeys: [...server.keys].map(([key_id, bytes]) => ({
        key_id,
        public_key: toBase64(bytes),
      })),
    };
    const child = spawn(process.execPath, [...ARGUMENTS, phone.folder, JSON.stringify(given)], {
      cwd: APP,
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    const ended = new Promise((resolve) => {
      child.once('close', (_code, signal) => resolve(signal));
    });
    const kill = () => void wait(Math.random() * LONGEST_WAIT_MS).then(() => child.kill('SIGKILL'));
    server.arriving = () => {
      if (batches === 0) kill();
    };
    let over: Run | null = null;
    let kept = 0;
    createInterface({ input: child.stdout }).on('line', (line) => {
      if (line !== 'kept') over = JSON.parse(line) as Run;
      else if ((kept += 1) === batches) kill();
    });
    const signal = await ended;
    // It has said how it went, or it was killed. It never ends by a fault of its own.
    if (over === null) expect(signal).toBe('SIGKILL');
    return over;
  }
  return { phone, server, save, run, close };
}

/** What stands on the phone after a kill, checked against the server. */
async function look({ phone, server }: Awaited<ReturnType<typeof phoneAndServer>>, saved: number) {
  const { store, member } = await openStoreOn(phone);
  expect(await store.verifyAllHashes()).toEqual({ looked: saved, wrong: [] });
  const { records, receipts } = await rowsOf(member);
  await member.database.close();
  const sent = records.filter(({ state }) => state !== 'saved');
  // Each is sent with its receipt or waits without one, and what is sent is at the server.
  expect(receipts.map(({ record_id }) => record_id).sort()).toEqual(
    sent.map(({ id }) => id).sort(),
  );
  for (const { record_id, ledger_no, payload_hash } of receipts) {
    const { receipt } = server.stored.get(record_id as string) ?? {};
    expect(receipt).toMatchObject({ ledger_no, payload_hash });
  }
  return { sent: sent.length, ahead: server.stored.size - sent.length };
}

it(`marks none as sent that is not, and loses none, after ${KILLS} kills while sending`, async () => {
  let kills = 0;
  /** Kills that fell between two receipts of a batch. */
  let between = 0;
  /** Kills after which the server held households that the phone did not know of. */
  let unknown = 0;
  let total = 0;
  async function killAgainAndAgain(): Promise<void> {
    const app = await phoneAndServer();
    let saved = 0;
    let sent = 0;
    while (kills < KILLS) {
      if (sent === saved) {
        await app.save();
        saved += HOUSEHOLDS;
      }
      const over = await app.run(Math.floor(Math.random() * BATCHES));
      const found = await look(app, saved);
      // What was sent stays sent.
      expect(found.sent).toBeGreaterThanOrEqual(sent);
      if (over === null) {
        kills += 1;
        if (found.sent < saved && (found.sent - sent) % BATCH !== 0) between += 1;
        if (found.ahead > 0) unknown += 1;
      }
      ({ sent } = found);
    }
    // Left alone, the app sends the rest, and the server has each household once.
    expect(await app.run()).toMatchObject({ ending: 'all_sent', failedChecks: 0, stayed: 0 });
    expect(await look(app, saved)).toEqual({ sent: saved, ahead: 0 });
    total += saved;
    app.close();
  }
  await Promise.all(Array.from({ length: AT_ONCE }, killAgainAndAgain));
  expect(kills).toBeGreaterThanOrEqual(KILLS);
  // Some fell where it matters most.
  expect(between).toBeGreaterThan(0);
  expect(unknown).toBeGreaterThan(0);
  // eslint-disable-next-line no-console -- the measured value of the criterion
  console.info(
    `${kills} kills while sending ${total} households: 0 lost, 0 twice. ${between} fell between two` +
      ` receipts, and after ${unknown} the server held some that the phone did not know of.`,
  );
}, 180_000);
