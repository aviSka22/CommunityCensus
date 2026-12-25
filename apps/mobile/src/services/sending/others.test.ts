/** @jest-environment node */
import type { Phone } from '@/dev/phone';
import { ANNA, BINA, saveAny, saveOne, syntheticHouseholds } from '@/services/record-store/testing';
import type { AfterBatches } from '@/services/sync/engine';
import { FakeServer } from '@/services/sync/testing';
import { currentName, keptName } from '@/storage/member-files';
import { failing, Killed } from '@/storage/node/phone';
import { watch } from '@/storage/testing';

import {
  appOfAnna,
  appWith,
  cut,
  MINUTE,
  on,
  openSendingApp,
  rowsFor,
  SECOND,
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
    const ways: string[] = [];
    const { phone, server, app } = await appOfAnna({
      through: (send) => (memberId, way, items, signal) => {
        ways.push(`${memberId === ANNA ? 'Anna' : 'Bina'}: ${way}`);
        return send(memberId, way, items, signal);
      },
    });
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
    ways.length = 0;
    const shown: unknown[] = [];
    server.arriving = () => void shown.push(app.engine.state().sendingFor);
    await app.triggers.syncNow();

    expect(on(server)).toEqual([`cca_${BINA}`, CCU]);
    // Bina's session is not even tried for them.
    expect(ways).toEqual(['Bina: session', 'Anna: credential']);
    expect(asked(server)).toEqual([binas, annas]);
    expect(annas.map((id) => server.stored.get(id)?.holdReason)).toEqual(
      Array(5).fill('no_live_sign_in'),
    );
    expect(await expectSafe(phone, server)).toEqual(Array(5).fill('held'));

    // Bina has one household, and hears of no other: not that it goes, not of its number or names.
    expect(shown).toEqual([BINA, null]);
    expect((await app.records().listRecords()).map(({ id }) => id)).toEqual(binas);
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

  it('sends them also where nobody is signed in, and has a check-in for her then too', async () => {
    const seen: unknown[] = [];
    const afterBatches: AfterBatches = ({ own, moment }) => {
      seen.push([own, moment]);
      return Promise.resolve();
    };
    const { phone, server, clock, app } = await appWith(3);
    end(app);
    phone.keys.delete('member.current');
    const next = await openSendingApp({ phone, server, clock, afterBatches });
    expect(next.auth.state().memberId).toBeNull();
    expect(on(server)).toEqual([CCU]);
    expect(await expectSafe(phone, server)).toEqual(Array(3).fill('held'));
    expect(seen).toEqual([[null, 'opened']]);
    expect(await next.triggers.syncNow()).toBeNull();
    expect(seen).toEqual([
      [null, 'opened'],
      [null, 'sync_now'],
    ]);
    // Back within five minutes, nobody is asked for anything.
    await next.leave();
    await next.toFront();
    expect(seen).toHaveLength(2);
    expect(server.requests).toHaveLength(1);
  });

  /** Of a phone that is full, no step that writes a count beside the files comes to anything. */
  const cannotCount = failing(/^device-index.*(INSERT|UPDATE)/, 13);
  /** Hears which files are opened from here on. */
  function openings({ disk }: Phone): readonly string[] {
    const opened: string[] = [];
    disk.fault = (step) => void (step.startsWith('open') && opened.push(step));
    return opened;
  }
  /** How many wait in each file of Anna's, as the phone knows it without her key. */
  async function countedOn({ disk }: Phone): Promise<readonly number[]> {
    const { index } = await disk.twin().start();
    return index.of(ANNA).files.map(({ waiting }) => waiting);
  }
  /** A household of Anna's waits, the phone has counted none, and nobody is signed in any more. */
  async function uncounted() {
    const { phone, server, clock, app } = await appOfAnna();
    const connect = cut(server);
    let isSaved = false;
    phone.disk.fault = (step) => {
      isSaved ||= step.includes('INSERT INTO revision');
      if (isSaved) cannotCount(step);
    };
    const [recordId = ''] = await app.save(1);
    end(app);
    phone.disk.fault = () => undefined;
    phone.keys.delete('member.current');
    expect(await countedOn(phone)).toEqual([0]);
    connect();
    server.requests.length = 0;
    return { phone, server, clock, recordId };
  }

  it('looks into a file once after each start, though the phone had counted nothing in it', async () => {
    const { phone, server, clock, recordId } = await uncounted();
    const app = await openSendingApp({ phone, server, clock });
    expect(asked(server)).toEqual([[recordId]]);
    const opened = openings(phone);
    await app.triggers.syncNow();
    expect(opened).toEqual([]);
  });

  it('looks into it again where it could not be opened the first time', async () => {
    const { phone, server, clock, recordId } = await uncounted();
    phone.disk.fault = failing(new RegExp(`^key\\? ${KEY}`));
    const app = await openSendingApp({ phone, server, clock });
    expect(server.requests).toEqual([]);
    phone.disk.fault = () => undefined;
    await app.triggers.syncNow();
    expect(asked(server)).toEqual([[recordId]]);
  });

  it('looks into it again where nothing got through, though the phone could not count either', async () => {
    const { phone, server, clock, recordId } = await uncounted();
    const connect = cut(server);
    phone.disk.fault = cannotCount;
    const app = await openSendingApp({ phone, server, clock });
    expect(await countedOn(phone)).toEqual([0]);
    connect();
    server.requests.length = 0;
    await app.triggers.syncNow();
    expect(asked(server)).toEqual([[recordId]]);
  });

  it('counts anew what is in a file, so that an empty one is not opened again', async () => {
    const { phone, server, clock, app } = await appWith(2);
    phone.disk.fault = cannotCount;
    await app.triggers.syncNow();
    end(app);
    phone.disk.fault = () => undefined;
    phone.keys.delete('member.current');
    expect(await countedOn(phone)).toEqual([2]);
    server.requests.length = 0;
    const next = await openSendingApp({ phone, server, clock });
    expect(await countedOn(phone)).toEqual([0]);
    const opened = openings(phone);
    await next.triggers.syncNow();
    expect(opened).toEqual([]);
    expect(server.requests).toEqual([]);
  });

  /** Bina's household waits, and two of Anna's, whose file or whose credential is then spoilt. */
  async function bothWait(spoil: (phone: Phone, server: FakeServer) => void) {
    const { phone, server, clock, app, ids: annas } = await appWith(2);
    const connect = cut(server);
    await app.signIn(BINA);
    const binas = await app.save(1);
    end(app);
    spoil(phone, server);
    connect();
    server.requests.length = 0;
    return { phone, server, clock, annas, binas };
  }

  it.each<[string, (server: FakeServer) => void]>([
    ['cannot be reached', (server) => void cut(server)],
    ['is busy', (server) => void server.refused.set(BINA, [503, 'try_later', 90])],
    ['is down', (server) => void server.refused.set(BINA, [500, 'internal'])],
  ])(
    'asks nothing for the first where the server %s: one request tells it',
    async (_how, spoil) => {
      const { phone, server, clock, binas } = await bothWait(() => undefined);
      spoil(server);
      await openSendingApp({ phone, server, clock });
      expect(asked(server)).toEqual([binas]);
    },
  );

  it('never shows the second how many of the first wait', async () => {
    const { server, app } = await appWith(2);
    cut(server);
    const shown: unknown[] = [];
    app.engine.subscribe(() => {
      if (app.store.records()?.memberId === BINA) shown.push(app.engine.status().waiting);
    });
    await app.signIn(BINA);
    expect(new Set(shown)).toEqual(new Set([0]));
  });

  it('tells the second nothing of a run that was only for the first', async () => {
    const { phone, server, clock, app, ids } = await appWith(2);
    const connect = cut(server);
    await app.signIn(BINA);
    end(app);
    connect();
    server.requests.length = 0;
    const next = await openSendingApp({ phone, server, clock });
    expect(asked(server)).toEqual([ids]);
    expect(next.engine.status()).toMatchObject({ last: null, waiting: 0, paused: null });
  });

  it.each<[string, (phone: Phone) => void]>([
    ['the key of her file is gone', (phone) => void phone.keys.delete(KEY)],
    ['her file is of no use', (phone) => phone.disk.parts().files.remove(currentName(ANNA))],
    ['her credential is gone', (phone) => void phone.keys.delete(`upload.${ANNA}`)],
  ])('sends the second’s though %s, and leaves every byte of the first’s', async (_what, spoil) => {
    const { phone, server, clock, binas } = await bothWait(spoil);
    const annas = () =>
      Object.entries(phone.disk.look()).filter(([name]) => name.startsWith(currentName(ANNA)));
    const before = annas();
    const next = await openSendingApp({ phone, server, clock });
    expect(asked(server)).toEqual([binas]);
    expect(annas()).toEqual(before);
    expect(next.engine.status()).toMatchObject({ waiting: 0, last: { result: 'all_sent' } });
  });

  it.each([
    ['the key store does not give her credential', `key\\? upload\\.${ANNA}`, false],
    ['her file does not close as it should', `${currentName(ANNA)}: close`, true],
  ])('ends its run as ever where %s, and sends what is left the next time', async (...trouble) => {
    const [, step, isSent] = trouble;
    const { phone, server, clock, annas, binas } = await bothWait(() => undefined);
    phone.disk.fault = failing(new RegExp(`^${step}`));
    const next = await openSendingApp({ phone, server, clock });
    phone.disk.fault = () => undefined;
    expect(asked(server)).toEqual(isSent ? [binas, annas] : [binas]);
    expect(next.events.at(-1)).toMatchObject({ kind: 'run_finished', result: 'all_sent' });
    expect(next.engine.status()).toMatchObject({ waiting: 0, isRunning: false });
    await next.triggers.syncNow();
    expect(asked(server)).toEqual([binas, annas]);
    expect(await expectSafe(phone, server)).toEqual(['held', 'held']);
  });

  it('lets twenty of the first’s for which the server has no time hold back none of hers', async () => {
    const { server, app, ids } = await appWith(21);
    const connect = cut(server);
    await app.signIn(BINA);
    connect();
    server.requests.length = 0;
    const heavy = new Set(ids.slice(0, 20));
    server.instead = ({ record_id }) =>
      heavy.has(record_id) ? { answer: 'try_later', reason: 'busy' } : null;
    await app.triggers.syncNow();
    await app.pass(30 * SECOND);
    expect(sizes(server)).toEqual([20, 1, 20]);
    expect([...server.stored.keys()]).toEqual(ids.slice(20));
  });

  it('sends hers where she had signed in only halfway, as soon as somebody signs in', async () => {
    const { phone, server, app, ids } = await appWith(2);
    const connect = cut(server);
    await app.signIn(BINA);
    connect();
    // Her file is open for her by then, and the phone cannot write down that she is here now.
    phone.silent = /^member\.current/;
    await expect(app.signIn(ANNA)).rejects.toThrow();
    phone.silent = null;
    server.requests.length = 0;
    await app.signIn(BINA);
    expect(asked(server)).toEqual([ids]);
    expect(await expectSafe(phone, server)).toEqual(['held', 'held']);
  });

  it('sends the second’s though the server refuses the credential of the first', async () => {
    const { phone, server, clock, annas, binas } = await bothWait((_phone, at) => {
      at.credentials.clear();
    });
    const next = await openSendingApp({ phone, server, clock });
    expect(asked(server)).toEqual([binas, annas]);
    expect([...server.stored.keys()]).toEqual(binas);
    expect(await expectSafe(phone, server)).toEqual(['saved', 'saved']);
    // It is not for Bina to do anything about it, and he is not told.
    expect(next.engine.status()).toMatchObject({
      ...{ waiting: 0, paused: null, sessionOver: null },
      last: { result: 'all_sent' },
    });
  });
});

it('tries a refused household again after its hour, whosever it is, and the one that is due first', async () => {
  const { server, clock, app } = await appWith(1);
  const connect = cut(server);
  await app.signIn(BINA);
  connect();
  server.instead = () => ({ answer: 'try_later', reason: 'too_large' });
  const from = clock.elapsed();
  for (let time = 0; time < 5; time += 1) await app.triggers.syncNow();
  await app.pass(30 * MINUTE);
  await app.save(1);
  for (let time = 0; time < 4; time += 1) await app.triggers.syncNow();
  const came: unknown[] = [];
  server.arriving = () => {
    came.push([Math.round((clock.elapsed() - from) / MINUTE), server.requests.at(-1)?.on]);
  };
  await app.pass(65 * MINUTE);
  expect(came).toEqual([
    [60, CCU],
    [90, `cca_${BINA}`],
  ]);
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
    const parts = { ...(await shared()), server: serverOfBoth() };
    const connect = cut(parts.server);
    const app = await openSendingApp(parts);
    connect();
    parts.server.requests.length = 0;
    const ended: AbortSignal[] = [];
    parts.server.arriving = (signal) => {
      if (parts.server.requests.at(-1)?.on !== CCU) return;
      ended.push(signal);
      return new Promise(() => undefined);
    };
    const run = app.triggers.syncNow();
    while (ended.length === 0) await turn();
    const isOver: unknown[] = [];
    parts.phone.disk.fault = (step) => {
      if (step === `open ${currentName(ANNA)}`) isOver.push(ended[0]?.aborted);
    };
    await app.signIn(ANNA);
    // Before her file was opened for her, and it was opened once.
    expect(isOver).toEqual([true]);
    expect(ended).toHaveLength(1);
    expect(on(parts.server)).toEqual([`cca_${BINA}`, CCU, CCA]);
    expect(await expectSafe(parts.phone, parts.server)).toEqual(Array(3).fill('received'));
    // The run was Bina's, and what it did for him stays true.
    expect(await run).toMatchObject({ memberId: BINA, received: 1 });
    expect(app.engine.status()).toMatchObject({ waiting: 0, isRunning: false });
  });

  it('holds up nothing that the second saved meanwhile, where her sign-in then comes to nothing', async () => {
    const parts = { ...(await shared()), server: serverOfBoth() };
    const { phone, server } = parts;
    const connect = cut(server);
    const app = await openSendingApp(parts);
    connect();
    let isAsked = false;
    server.arriving = () => {
      isAsked = server.requests.at(-1)?.on === CCU;
      return isAsked ? new Promise(() => undefined) : undefined;
    };
    const run = app.triggers.syncNow();
    while (!isAsked) await turn();
    const saved = await saveAny(app.records());
    // The run ends for her, and then the phone cannot write down that she is the one here now.
    phone.silent = /^member\.current/;
    await expect(app.signIn(ANNA)).rejects.toThrow();
    phone.silent = null;
    await run;
    await app.quiet();
    expect(app.records().memberId).toBe(BINA);
    server.arriving = () => undefined;
    await app.pass(30 * SECOND);
    expect(server.stored.get(saved.recordId)).toBeDefined();
    expect(app.engine.status()).toMatchObject({ waiting: 0, nextRunAt: null });
  });

  /** One sign-in for each step of the sending, in parts that take turns with the steps. */
  const PARTS = Array.from({ length: 32 }, (_, part) => part);
  it.each(PARTS)(
    'finds each of them in her file, sent once, at whichever step she comes (%i of 32)',
    async (part) => {
      const prepared = await shared();
      for (let at = part; ; at += PARTS.length) {
        const parts = { phone: prepared.phone.twin(), clock: prepared.clock };
        const server = serverOfBoth();
        const connect = cut(server);
        const app = await openSendingApp({ ...parts, server });
        connect();
        const signIn: { over?: Promise<void> } = {};
        let step = 0;
        let isOver = false;
        const { seen } = watch(parts.phone.disk, () => {
          if (step === at && !isOver) signIn.over = app.signIn(ANNA);
          step += 1;
        });
        await app.triggers.syncNow();
        isOver = true;
        await signIn.over;
        await app.quiet();
        expect(seen.most).toBeLessThanOrEqual(1);
        expect(await expectSafe(parts.phone, server)).not.toContain('saved');
        expect(await expectSafe(parts.phone, server, BINA)).toEqual(['received']);
        expect(server.stored.size).toBe(4);
        if (signIn.over === undefined) {
          expect(at).toBeGreaterThan(20);
          return;
        }
        expect(app.records().memberId).toBe(ANNA);
        expect(app.engine.status()).toMatchObject({ waiting: 0, isRunning: false });
        end(app);
      }
    },
  );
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

  it('let the run say that some are left, whichever file they are in', async () => {
    const { phone, server, clock, key, current } = await phoneWithKept();
    phone.keys.set(KEY, key);
    server.instead = ({ record_id }) =>
      record_id === current[0] ? { answer: 'try_later', reason: 'too_large' } : null;
    const app = await openSendingApp({ phone, server, clock });
    expect(app.engine.state().last).toMatchObject({ received: 24, stayed: 1, ending: 'some_left' });
    expect(app.engine.status()).toMatchObject({ waiting: 1, last: { result: 'some_left' } });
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

  it('send a household too of which a change is open: nobody can end that change any more', async () => {
    const { phone, server, clock, app, ids } = await appWith(2);
    await app.records().openChangeDraft(ids[0] ?? '');
    end(app);
    const key = phone.keys.get(KEY) ?? '';
    phone.keys.delete(KEY);
    end(await openSendingApp({ phone, server, clock }));
    phone.keys.set(KEY, key);
    server.requests.length = 0;
    const next = await openSendingApp({ phone, server, clock });
    await next.store.carryOn();
    await next.quiet();
    // The form of the change stayed in the file that was set aside, and is in no list.
    expect(await next.records().listDrafts()).toEqual([]);
    expect(asked(server)).toEqual([ids]);
    expect(server.stored.get(ids[0] ?? '')).toMatchObject({ rev: 1 });
    expect(next.engine.status()).toMatchObject({ waiting: 0, last: { result: 'all_sent' } });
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
