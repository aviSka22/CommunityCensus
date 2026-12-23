/** @jest-environment node */
import { createHash } from 'node:crypto';

import type { Phone } from '@/dev/phone';
import { ANNA, BINA, saveOne, syntheticHouseholds } from '@/services/record-store/testing';
import { FakeServer, TestClock } from '@/services/sync/testing';
import { currentName, keptName } from '@/storage/member-files';
import { failing, Killed } from '@/storage/node/phone';

import {
  appOfAnna,
  appWith,
  cut,
  on,
  openSendingApp,
  rowsFor,
  sizes,
  type SendingApp,
} from './testing';

const KEY = `dbkey.${ANNA}`;
const [CCA, CCU] = [`cca_${ANNA}`, `ccu_${ANNA}`];
const turn = () => new Promise((resolve) => setImmediate(resolve));

/** Ends the app as the system does. */
const end = (app: SendingApp) => expect(() => app.end()).toThrow(Killed);
/** The households of the requests from this one on, by ID. */
const asked = (server: FakeServer, from = 0) =>
  server.requests.slice(from).map(({ items }) => items.map(({ record_id }) => record_id));
/** Each household stands at the server once, in the bytes that this member's file holds. */
async function expectSafe(phone: Phone, server: FakeServer, memberId = ANNA) {
  const rows = await rowsFor(phone, 'record', memberId);
  const revisions = await rowsFor(phone, 'revision', memberId);
  const receipts = await rowsFor(phone, 'receipt', memberId);
  for (const { id, state } of rows) {
    const { bytes } = revisions.find(({ record_id }) => record_id === id) ?? {};
    const isStored = server.stored.get(String(id));
    if (isStored) expect(Buffer.from(bytes as Uint8Array).equals(isStored.bytes)).toBe(true);
    // Never said to be sent without a receipt, and never without the server having it.
    const hasReceipt = receipts.some(({ record_id }) => record_id === id);
    expect([id, hasReceipt]).toEqual([id, state !== 'saved']);
    if (state !== 'saved') expect(isStored).toBeDefined();
  }
  return rows.map(({ state }) => state);
}

describe('a phone that two members share', () => {
  it('sends what the first has left on her own credential, after the second’s, and shows nobody', async () => {
    const said = ['log', 'info', 'warn', 'error', 'debug'] as const;
    const spies = said.map((how) => jest.spyOn(console, how).mockImplementation(() => undefined));
    const { phone, server, app } = await appOfAnna();
    const connect = cut(server);
    const households = syntheticHouseholds(5, 16);
    const annas: string[] = [];
    for (const household of households) {
      annas.push((await saveOne(app.records(), household)).recordId);
    }
    await app.quiet();
    await app.signIn(BINA);
    app.events.length = 0;
    const binas = await app.save(1);
    connect();
    server.requests.length = 0;
    await app.triggers.syncNow();

    expect(on(server)).toEqual([`cca_${BINA}`, CCU]);
    expect(asked(server)).toEqual([binas, annas]);
    expect(annas.map((id) => server.stored.get(id)?.holdReason)).toEqual(
      Array(5).fill('no_live_sign_in'),
    );
    expect(await expectSafe(phone, server)).toEqual(Array(5).fill('held'));

    // Bina has one household, and hears of no other: not of its number, not of its names.
    expect((await app.records().listRecords()).map(({ recordId, id }) => recordId ?? id)).toEqual(
      binas,
    );
    expect(app.engine.status()).toMatchObject({ waiting: 0, inFlight: [] });
    expect(app.engine.state().last).toMatchObject({ memberId: BINA, received: 1, held: 0 });
    const told = JSON.stringify([app.events, ...spies.map(({ mock }) => mock.calls)]);
    const names = households.flatMap(({ members }) => members.map(({ name_kn }) => name_kn));
    expect(names.length).toBeGreaterThan(5);
    for (const secret of [...names, ...annas, ...households.map(({ mobile }) => mobile)]) {
      expect(told).not.toContain(secret);
    }
    spies.forEach((spy) => spy.mockRestore());
  });

  it('sends them also where nobody is signed in, and asks for no check-in then', async () => {
    const afterBatches = jest.fn(() => Promise.resolve());
    const { phone, server, clock, app } = await appWith(3);
    end(app);
    phone.keys.delete('member.current');
    const next = await openSendingApp({ phone, server, clock, afterBatches });
    expect(next.auth.state().memberId).toBeNull();
    expect(on(server)).toEqual([CCU]);
    expect(await expectSafe(phone, server)).toEqual(Array(3).fill('held'));
    expect(afterBatches).not.toHaveBeenCalled();
    expect(await next.triggers.syncNow()).toBeNull();
    expect(server.requests).toHaveLength(1);
  });

  it('looks into a file once after each start, though the phone had counted nothing in it', async () => {
    const { phone, server, clock, app } = await appOfAnna();
    const connect = cut(server);
    // A full phone: the household is saved, and the count beside the file is not written.
    phone.disk.fault = failing(/^device-index.*(INSERT|UPDATE)/, 13);
    const [recordId = ''] = await app.save(1);
    phone.disk.fault = () => undefined;
    await app.signIn(BINA);
    end(app);
    connect();
    server.requests.length = 0;
    const next = await openSendingApp({ phone, server, clock });
    expect(asked(server)).toEqual([[recordId]]);
    const opened: string[] = [];
    phone.disk.fault = (step) => void (step.startsWith('open') && opened.push(step));
    await next.triggers.syncNow();
    expect(opened).toEqual([]);
  });

  it.each<[string, (phone: Phone, server: FakeServer) => void]>([
    ['the key of her file is gone', (phone) => void phone.keys.delete(KEY)],
    ['her file is of no use', (phone) => phone.disk.parts().files.remove(currentName(ANNA))],
    ['her credential is gone', (phone) => void phone.keys.delete(`upload.${ANNA}`)],
    ['the server refuses her credential', (_phone, server) => void server.credentials.clear()],
  ])('sends the second’s though %s, and leaves the first’s as they are', async (_what, spoil) => {
    const { phone, server, clock, app } = await appWith(2);
    await app.leave();
    const connect = cut(server);
    await app.signIn(BINA);
    const binas = await app.save(1);
    end(app);
    spoil(phone, server);
    const before = phone.disk.look()[currentName(ANNA)];
    connect();
    server.requests.length = 0;
    const next = await openSendingApp({ phone, server, clock });
    expect(asked(server)[0]).toEqual(binas);
    expect([...server.stored.keys()]).toEqual(binas);
    if (server.requests.length === 1) expect(phone.disk.look()[currentName(ANNA)]).toBe(before);
    expect(next.engine.status()).toMatchObject({ waiting: 0, last: { result: 'all_sent' } });
  });
});

describe('the first member, who signs in again while the phone sends hers for her', () => {
  /** Anna has left three households here, and Bina has one. Nothing has got through so far. */
  async function shared() {
    const { phone, server, clock, app } = await appWith(3);
    cut(server);
    await app.signIn(BINA);
    await app.save(1);
    end(app);
    return { phone, clock };
  }
  function serverOfBoth() {
    const server = new FakeServer();
    for (const member of [ANNA, BINA]) {
      server.sessions.set(`cca_${member}`, member);
      server.credentials.set(`ccu_${member}`, member);
    }
    return server;
  }

  it('waits for no answer: the request is ended, and her households go on her session', async () => {
    const { phone, clock } = await shared();
    const server = serverOfBoth();
    let ended: AbortSignal | undefined;
    server.arriving = (signal) => {
      if (server.requests.at(-1)?.on !== CCU) return;
      ended = signal;
      return new Promise(() => undefined);
    };
    const parts = { phone, server, clock };
    let app: SendingApp | undefined;
    void openSendingApp(parts).then((opened) => (app = opened));
    while (ended === undefined) await turn();
    // The app is there, though its first run is not over.
    const { auth } = phone.running;
    phone.replies = [...signInReplies(ANNA)];
    await auth.requestCode('0912345678');
    await auth.verifyCode('123456');
    expect(ended.aborted).toBe(true);
    while (app === undefined) await turn();
    await app.quiet();
    expect(on(server)).toEqual([`cca_${BINA}`, CCU, CCA]);
    expect(await expectSafe(phone, server)).toEqual(Array(3).fill('received'));
  });
});

describe('files that were set aside', () => {
  /** Twenty households are in a file that would not open, and five in the one after it. */
  async function phoneWithKept() {
    const { phone, server, clock, app, ids: kept } = await appWith(20);
    end(app);
    const key = phone.keys.get(KEY) ?? '';
    phone.keys.delete(KEY);
    const connect = cut(server);
    const next = await openSendingApp({ phone, server, clock });
    await next.store.carryOn();
    const current = await next.save(5);
    expect(next.engine.status().waiting).toBe(25);
    end(next);
    connect();
    server.requests.length = 0;
    phone.sent.length = 0;
    return { phone, server, clock, key, kept, current };
  }

  it('send what is in them once they open again, after what is in the current one', async () => {
    const { phone, server, clock, key, kept, current } = await phoneWithKept();
    phone.keys.set(KEY, key);
    const app = await openSendingApp({ phone, server, clock });
    expect(asked(server)).toEqual([current, kept]);
    expect(on(server)).toEqual([CCA, CCA]);
    expect(phone.sent).toEqual([]);
    expect(server.stored.size).toBe(25);
    expect(app.engine.status()).toMatchObject({ waiting: 0, last: { result: 'all_sent' } });
    expect(app.engine.state().last).toMatchObject({ memberId: ANNA, received: 25 });
    await app.triggers.syncNow();
    expect(server.requests).toHaveLength(2);
    // What is empty is still kept.
    expect(Object.keys(phone.disk.look())).toContain(keptName(ANNA, 1));
  });

  it('never send a household whose bytes have changed, which goes on waiting in its file', async () => {
    const { phone, server, clock, key, kept } = await phoneWithKept();
    const raw = await phone.disk.parts().storage.open(keptName(ANNA, 1));
    await raw.run(`PRAGMA key = "x'${key}'"`);
    await raw.run('DROP TRIGGER revision_never_updated');
    await raw.run("UPDATE revision SET bytes = x'7b7d' WHERE record_id = ?", kept[7] ?? '');
    await raw.close();
    phone.keys.set(KEY, key);
    const app = await openSendingApp({ phone, server, clock });
    await app.triggers.syncNow();
    expect(server.stored.size).toBe(24);
    expect(asked(server).flat()).not.toContain(kept[7]);
    expect(app.engine.status().waiting).toBe(1);
  });

  it('that stay closed are left as they are, byte for byte, and hold nothing back', async () => {
    const { phone, server, clock, current } = await phoneWithKept();
    const inFolder = (name: string) => {
      const { files } = phone.disk.parts();
      const all = files.names().filter((one) => one.startsWith(name) && !one.endsWith('-shm'));
      return all.map((one) => [one, files.checksum(one)]);
    };
    const before = inFolder(keptName(ANNA, 1));
    expect(before.length).toBeGreaterThan(0);
    const app = await openSendingApp({ phone, server, clock });
    await app.triggers.syncNow();
    expect(asked(server)).toEqual([current]);
    expect(app.engine.status().waiting).toBe(20);
    end(app);
    expect(inFolder(keptName(ANNA, 1))).toEqual(before);
  });

  it('go on the credential of their member where the session is over', async () => {
    const { phone, server, clock, key } = await phoneWithKept();
    phone.keys.set(KEY, key);
    server.refused.set(ANNA, [403, 'member_switched_off']);
    await openSendingApp({ phone, server, clock });
    expect(on(server)).toEqual([CCA, CCU, CCU]);
    expect(sizes(server)).toEqual([5, 5, 20]);
    expect(new Set([...server.stored.values()].map(({ holdReason }) => holdReason))).toEqual(
      new Set(['member_inactive']),
    );
  });
});
void [createHash, TestClock];
