/** @jest-environment node */
import { TIME_LIMIT_MS } from '@/network/client';
import { ServerError } from '@/network/errors';
import {
  ANNA,
  BINA,
  openStoreOn,
  rowsOf,
  saveAny,
  saveChange,
} from '@/services/record-store/testing';
import type { RecordStore } from '@/services/record-store/store';
import type { Receipt } from '@/services/record-store/types';
import { failing, PhoneFolder } from '@/storage/node/phone';

import { createBatchSize } from './batching';
import { createSender, sendFrom, type SenderParts } from './sender';
import { FakeServer, SignIns, type AnswerSent, type Refusal } from './testing';

/** A phone on which Anna is signed in and has saved households, and the server that it talks to. */
async function phoneWith(count: number) {
  const phone = new PhoneFolder();
  const { store, member, index } = await openStoreOn(phone);
  const ids: string[] = [];
  while (ids.length < count) ids.push((await saveAny(store)).recordId);
  const server = new FakeServer();
  const who = new SignIns(server);
  who.signIn(ANNA);
  const recordsOf: SenderParts['recordsOf'] = (memberId) => (memberId === ANNA ? store : null);
  const parts = { transport: who.transport(), keys: server.keys };
  const sender = createSender({ recordsOf, ...parts });
  /** One run over the file, as the engine makes it, in batches of this size. */
  const sending = (most: number, signal?: AbortSignal) =>
    sendFrom({ memberId: ANNA, sending: store.sending, way: () => 'session' }, parts, {
      ...{ size: { ...createBatchSize(), now: () => most }, tried: new Set() },
      ...(signal && { signal }),
    });
  /** The state of each household, in the order in which they were saved. */
  const states = async () => (await rowsOf(member)).records.map(({ state }) => state);
  const attempts = async () =>
    (await rowsOf(member)).attempts.map((row) => [row['last_answer'], row['consecutive_failures']]);
  return { phone, store, member, index, ids, server, who, sender, sending, states, attempts };
}

const all = (count: number, state: string) => Array.from({ length: count }, () => state);

describe('a run', () => {
  it('sends everything that waits, the oldest first and 20 at a time', async () => {
    const { store, member, index, ids, server, sender, states } = await phoneWith(45);
    const seen: unknown[] = [];
    sender.subscribe(() => seen.push(sender.state().sendingFor));
    server.arriving = () => expect(sender.state().sendingFor).toBe(ANNA);

    const run = await sender.runOnce(ANNA);
    expect(run).toEqual({
      ...{ memberId: ANNA, ending: 'all_sent' },
      ...{ received: 45, held: 0, failedChecks: 0, stayed: 0 },
    });
    expect(sender.state()).toEqual({ sendingFor: null, last: run });
    expect(new Set(seen)).toEqual(new Set([ANNA, null]));

    const sent = server.requests.map(({ items }) => items.map(({ record_id }) => record_id));
    expect(sent).toEqual([ids.slice(0, 20), ids.slice(20, 40), ids.slice(40)]);
    // Packed on the way, and at the server the very bytes of Save.
    expect(server.requests.map(({ isPacked }) => isPacked)).toEqual([true, true, true]);
    for (const [recordId, { bytes }] of server.stored) {
      expect(new Uint8Array(bytes)).toEqual((await store.readRevision(recordId, 1))?.bytes);
    }
    expect(await states()).toEqual(all(45, 'received'));
    const { receipts, status } = await rowsOf(member);
    expect(new Set(receipts.map(({ record_id }) => record_id))).toEqual(new Set(ids));
    expect(status).toMatchObject({ last_run_result: 'all_sent' });
    expect(index.of(ANNA).files).toMatchObject([{ waiting: 0 }]);
  });

  it('goes on where the phone cannot note how many wait', async () => {
    const { phone, sender, states } = await phoneWith(45);
    phone.fault = failing(/^device-index\.db: /);
    expect(await sender.runOnce(ANNA)).toMatchObject({ ending: 'all_sent', received: 45 });
    expect(await states()).toEqual(all(45, 'received'));
  });

  it('asks nothing and writes nothing where nothing waits', async () => {
    const { member, server, sender } = await phoneWith(0);
    const before = await rowsOf(member);
    expect(await sender.runOnce(ANNA)).toMatchObject({ ending: 'all_sent', received: 0 });
    expect(server.requests).toEqual([]);
    expect(await rowsOf(member)).toEqual(before);
  });

  it('is none where the file of the member is not open', async () => {
    const { server, sender } = await phoneWith(1);
    expect(await sender.runOnce(BINA)).toBeNull();
    expect(sender.state()).toEqual({ sendingFor: null, last: null });
    expect(server.requests).toEqual([]);
  });
});

describe('the answer for one household', () => {
  it.each<[string, Partial<AnswerSent>, string, object]>([
    ['received', { answer: 'received' }, 'received', { hold_reason: null }],
    [
      'held',
      { answer: 'held', reason: 'member_inactive' },
      'held',
      { hold_reason: 'member_inactive' },
    ],
    [
      'already held, the first copy received',
      { answer: 'already_held', original_answer: 'received' },
      'received',
      { hold_reason: null },
    ],
    [
      'already held, the first copy held',
      { answer: 'already_held', original_answer: 'held', hold_reason: 'not_bound_phone' },
      'held',
      { hold_reason: 'not_bound_phone' },
    ],
    // The first copy was a change, or a held one that was let in since (PA-55).
    ['already held, and no word of the first copy', { answer: 'already_held' }, 'received', {}],
    // The receipt is what counts. A reason is written down only where it is a code.
    ['held, and no word why', { answer: 'held' }, 'held', { hold_reason: null }],
    ['held, and no code', { answer: 'held', reason: 'N. Mahesh' }, 'held', { hold_reason: null }],
  ])('%s, with a true receipt', async (_what, said, state, row) => {
    const { member, server, sender, attempts } = await phoneWith(1);
    server.answer = (answer) => ({
      ...{ record_id: answer.record_id, receipt: (answer as AnswerSent).receipt },
      ...said,
    });
    const run = await sender.runOnce(ANNA);
    expect(run).toMatchObject({ ending: 'all_sent', [state]: 1 });
    const { records, receipts } = await rowsOf(member);
    expect(records).toMatchObject([{ state, received_rev: 1, ...row }]);
    expect(receipts).toMatchObject([{ answer: said.answer }]);
    expect(await attempts()).toEqual([[said.answer, 0]]);
  });

  it.each<[string, object, string, number]>([
    ['busy', { answer: 'try_later', reason: 'busy' }, 'busy', 0],
    ['hash_mismatch', { answer: 'try_later', reason: 'hash_mismatch' }, 'hash_mismatch', 1],
    ['too_large', { answer: 'try_later', reason: 'too_large' }, 'too_large', 1],
    ['sign_in', { answer: 'try_later', reason: 'sign_in' }, 'sign_in', 1],
    ['a new reason', { answer: 'try_later', reason: 'on_the_moon' }, 'on_the_moon', 1],
    ['no reason', { answer: 'try_later' }, 'unreadable', 1],
    ['a word that this app does not know', { answer: 'stored' }, 'unreadable', 1],
    ['no word', {}, 'unreadable', 1],
    ['a word that is none', { answer: { received: true } }, 'unreadable', 1],
  ])('that proves nothing leaves it saved: %s', async (_what, said, code, inARow) => {
    const { store, member, server, sender, states, attempts } = await phoneWith(2);
    // The second one of the batch. Even a true receipt beside such a word is not looked at.
    server.answer = (answer) =>
      answer.record_id === server.requests.at(-1)?.items[1]?.record_id
        ? { record_id: answer.record_id, receipt: (answer as AnswerSent).receipt, ...said }
        : answer;
    expect(await sender.runOnce(ANNA)).toMatchObject({
      ...{ ending: 'some_left', received: 1, failedChecks: 0, stayed: 1 },
    });
    expect(server.requests).toHaveLength(1);
    expect(await states()).toEqual(['received', 'saved']);
    expect(await attempts()).toEqual([
      ['received', 0],
      [code, inARow],
    ]);
    const { receipts, status } = await rowsOf(member);
    expect(receipts).toHaveLength(1);
    expect(status).toMatchObject({ last_run_result: 'some_left' });
    expect(status).not.toHaveProperty('failed_receipts');
    expect(await store.countWaiting()).toBe(1);
  });
});

describe('a receipt that fails a check', () => {
  type Spoil = (server: FakeServer) => void;
  const change = (more: Partial<Receipt>): Spoil => {
    return (server) => void (server.receipt = (receipt) => ({ ...receipt, ...more }));
  };
  it.each<[string, string, Spoil]>([
    [
      'a bad signature',
      'receipt_signature',
      (server) => {
        server.answer = (answer) => {
          const { receipt } = answer as Required<AnswerSent>;
          const first = receipt.signature.startsWith('A') ? 'B' : 'A';
          const signature = first + receipt.signature.slice(1);
          return { ...answer, receipt: { ...receipt, signature } };
        };
      },
    ],
    // These are signed as they stand, so that nothing but the check of its name refuses them.
    ['the wrong hash', 'receipt_payload_hash', change({ payload_hash: 'ab'.repeat(32) })],
    ['the wrong household', 'receipt_record_id', change({ record_id: BINA })],
    ['the wrong revision', 'receipt_rev', change({ rev: 2 })],
    ['an older epoch', 'receipt_ledger_epoch', change({ ledger_epoch: 0 })],
    ['a newer epoch', 'receipt_ledger_epoch', change({ ledger_epoch: 2 })],
    [
      'a key that the app does not know',
      'receipt_key_id',
      (server) => void (server.signsWith = new FakeServer().current),
    ],
    [
      'an unknown key under the name of a known one',
      'receipt_signature',
      (server) => {
        server.signsWith = { ...new FakeServer().current, id: server.current.id };
      },
    ],
    [
      'no receipt at all',
      'receipt_unreadable',
      (server) => void (server.answer = ({ receipt: _none, ...answer }) => answer),
    ],
  ])('marks nothing sent: %s', async (_what, code, spoil) => {
    const { member, server, sender, states, attempts } = await phoneWith(3);
    spoil(server);
    expect(await sender.runOnce(ANNA)).toMatchObject({
      ...{ ending: 'some_left', received: 0, held: 0, failedChecks: 3, stayed: 0 },
    });
    expect(server.requests).toHaveLength(1);
    expect(server.stored.size).toBe(3);
    expect(await states()).toEqual(all(3, 'saved'));
    expect(await attempts()).toEqual(Array(3).fill([code, 1]));
    const { receipts, status } = await rowsOf(member);
    expect(receipts).toEqual([]);
    expect(status).toMatchObject({ failed_receipts: '3' });

    // They go again, and the receipts that the server made at the first time come back whole.
    const good = new FakeServer();
    server.receipt = good.receipt;
    server.answer = good.answer;
    server.signsWith = server.current;
    expect(await sender.runOnce(ANNA)).toMatchObject({ ending: 'all_sent', received: 3 });
    expect(await states()).toEqual(all(3, 'received'));
    expect(server.stored.size).toBe(3);
  });

  it('is not one that is signed with the spare', async () => {
    const { server, sender, states } = await phoneWith(1);
    server.signsWith = server.spare;
    expect(await sender.runOnce(ANNA)).toMatchObject({ ending: 'all_sent', received: 1 });
    expect(await states()).toEqual(['received']);
  });

  it('costs only its own household', async () => {
    const { server, sender, ids, states } = await phoneWith(20);
    server.receipt = (receipt) => (receipt.record_id === ids[7] ? { ...receipt, rev: 3 } : receipt);
    expect(await sender.runOnce(ANNA)).toMatchObject({ received: 19, failedChecks: 1 });
    expect((await states()).indexOf('saved')).toBe(7);
  });
});

describe('no answer, or none to this request', () => {
  const refusedWith =
    (...[status, code]: Refusal) =>
    (server: FakeServer) =>
      void server.refused.set(ANNA, [status, code]);
  const replying =
    (reply: FakeServer['reply'], status = 200) =>
    (server: FakeServer) => {
      server.reply = reply;
      server.status = status;
    };
  const lost = () => Promise.reject(new TypeError('Network request failed'));
  const items = (change: (items: object[]) => unknown) =>
    replying((sent) => ({ server_time: 'now', items: change([...sent]) }));

  it.each<[string, string, (server: FakeServer) => void]>([
    ['no connection', 'out_of_reach', (server) => void (server.arriving = lost)],
    [
      'a connection that is lost after everything was stored',
      'out_of_reach',
      (server) => void (server.leaving = lost),
    ],
    [
      'a reply that is cut short',
      'unreadable',
      replying((sent) => JSON.stringify({ items: sent }).slice(0, -40)),
    ],
    ['the page of another server', 'unreadable', replying(() => '<html>Sign in</html>')],
    ['nothing', 'unreadable', replying(() => '')],
    ['null', 'unreadable', replying(() => 'null')],
    ['a list', 'unreadable', replying((sent) => sent)],
    ['no items', 'unreadable', replying(() => ({ server_time: 'now' }))],
    ['items that are no list', 'unreadable', items(() => ({ length: 3 }))],
    ['fewer answers than households', 'unreadable', items((sent) => sent.slice(0, 2))],
    ['more answers than households', 'unreadable', items((sent) => [...sent, sent[0]])],
    ['no answer at all', 'unreadable', items(() => [])],
    ['the answers in another order', 'unreadable', items((sent) => sent.reverse())],
    ['one answer twice', 'unreadable', items(([one, two]) => [one, two, two])],
    ['an answer that is null', 'unreadable', items(([one, two]) => [one, two, null])],
    [
      'an answer for another household',
      'unreadable',
      items(([one, two, three]) => [one, two, { ...three, record_id: BINA }]),
    ],
    ...[201, 202, 204, 206].map((status): [string, string, (server: FakeServer) => void] => [
      `true answers with a ${status}`,
      'unreadable',
      (server) => void (server.status = status),
    ]),
    ['a proxy that is broken', 'unreadable', replying(() => ({ detail: 'x' }), 502)],
    ['a server that fails', 'internal_error', refusedWith(500, 'internal_error')],
    ['a server with no time', 'try_later', refusedWith(503, 'try_later')],
    ['too much at once', 'too_large', refusedWith(413, 'too_large')],
    [
      'a request that it does not understand',
      'invalid_request',
      refusedWith(422, 'invalid_request'),
    ],
    ['a code that is none', 'unreadable', refusedWith(500, 'N. Mahesh')],
  ])('leaves every household saved: %s', async (_what, code, spoil) => {
    const { member, server, sender, states, attempts } = await phoneWith(3);
    spoil(server);
    expect(await sender.runOnce(ANNA)).toMatchObject({
      ...{ ending: 'failed', received: 0, held: 0, failedChecks: 0, stayed: 0 },
    });
    expect(server.requests).toHaveLength(1);
    expect(await states()).toEqual(all(3, 'saved'));
    // It is not the fault of any of them.
    expect(await attempts()).toEqual(Array(3).fill([code, 0]));
    const { receipts, status } = await rowsOf(member);
    expect(receipts).toEqual([]);
    expect(status).toMatchObject({ last_run_result: 'failed' });

    const good = new FakeServer();
    server.arriving = good.arriving;
    server.leaving = good.leaving;
    server.reply = good.reply;
    server.status = 200;
    server.refused.clear();
    expect(await sender.runOnce(ANNA)).toMatchObject({ ending: 'all_sent', received: 3 });
    expect(await states()).toEqual(all(3, 'received'));
    expect(server.stored.size).toBe(3);
  });

  it('is what comes after 30 seconds, whatever the server has done by then', async () => {
    const { server, sender, states, attempts } = await phoneWith(2);
    server.leaving = (signal) =>
      new Promise((_leaves, fails) => {
        signal.addEventListener('abort', () => fails(new Error('Aborted')));
      });
    jest.useFakeTimers();
    try {
      const run = sender.runOnce(ANNA);
      let isOver = false;
      void run.then(() => (isOver = true));
      // The server keeps a request waiting for 20 seconds at most, and a body has 60 to come: it is
      // never the first to give up, and never still at it when the phone has long gone.
      expect(TIME_LIMIT_MS).toBe(30_000);
      await jest.advanceTimersByTimeAsync(TIME_LIMIT_MS - 1);
      expect([isOver, server.stored.size]).toEqual([false, 2]);
      await jest.advanceTimersByTimeAsync(1);
      expect(await run).toMatchObject({ ending: 'failed' });
    } finally {
      jest.useRealTimers();
    }
    expect(await states()).toEqual(all(2, 'saved'));
    expect(await attempts()).toEqual(Array(2).fill(['too_slow', 0]));
  });
});

describe('one household that is at fault itself', () => {
  /** The storage has changed a byte of it: the store sees that by its hash. */
  const damage = ({ sending }: RecordStore, recordId = '') => {
    const { isWhole } = sending;
    sending.isWhole = async (one) => one.recordId !== recordId && isWhole(one);
  };

  it('is not sent where its bytes are damaged, and the others are', async () => {
    const { store, server, sender, ids, states, attempts } = await phoneWith(3);
    damage(store, ids[1]);
    expect(await sender.runOnce(ANNA)).toMatchObject({
      ...{ ending: 'some_left', received: 2, stayed: 1 },
    });
    expect(server.requests.map(({ items }) => items.length)).toEqual([2]);
    expect(server.stored.has(ids[1] ?? '')).toBe(false);
    expect(await states()).toEqual(['received', 'saved', 'received']);
    expect(await attempts()).toContainEqual(['hash_mismatch', 1]);
    // It goes on being counted as one that waits.
    expect(await store.countWaiting()).toBe(1);
  });

  it('asks nothing at all where no other is there', async () => {
    const { store, server, sender, ids } = await phoneWith(1);
    damage(store, ids[0]);
    expect(await sender.runOnce(ANNA)).toMatchObject({ ending: 'some_left', stayed: 1 });
    expect(server.requests).toEqual([]);
  });

  it('is counted against where the server calls it too large alone, and the next one goes', async () => {
    const { server, sending, attempts, ids } = await phoneWith(2);
    server.arriving = () => {
      const isLarge = server.requests.at(-1)?.items[0]?.record_id === ids[0];
      if (isLarge) server.refused.set(ANNA, [413, 'too_large']);
      else server.refused.clear();
    };
    const sent = await sending(1);
    expect(sent).toMatchObject({ ending: 'some_left', received: 1, stayed: 1, cutOff: null });
    expect(await attempts()).toEqual([
      ['too_large', 1],
      ['received', 0],
    ]);
  });
});

describe('how long a busy server is to be left alone', () => {
  it.each<[string, unknown, number]>([
    ['is what it says', 90, 90],
    ['is 30 seconds where it says nothing', undefined, 30],
    ['is 30 seconds where that is no time', 'soon', 30],
    ['is 30 seconds where that would be over by now', -5, 30],
    ['is an hour where it says a day', 86_400, 3600],
  ])('%s, and that counts against no household', async (_what, said, busySeconds) => {
    const { server, sending, attempts, ids } = await phoneWith(3);
    const seconds = said as number | undefined;
    server.instead = (_item, at) =>
      at === 1 ? { answer: 'try_later', reason: 'busy', retry_after_seconds: seconds } : null;
    expect(await sending(2)).toMatchObject({
      ...{ ending: 'some_left', received: 1, stayed: 1, cutOff: 'busy', busySeconds },
      putOff: [ids[1]],
    });
    // The second batch did not go any more, and now the whole request comes to nothing.
    expect(server.requests).toHaveLength(1);
    server.refused.set(ANNA, [503, 'try_later', seconds]);
    expect(await sending(2)).toMatchObject({ ending: 'failed', cutOff: 'busy', busySeconds });
    expect(server.requests).toHaveLength(2);
    expect((await attempts()).map(([, inARow]) => inARow)).toEqual([0, 0, 0]);
  });

  it('is the longest of the times that it names, and a 429 means the same', async () => {
    const { server, sending } = await phoneWith(3);
    server.instead = (_item, at) => ({
      ...{ answer: 'try_later', reason: 'busy', retry_after_seconds: 90 - at * 30 },
    });
    expect(await sending(3)).toMatchObject({ cutOff: 'busy', busySeconds: 90 });
    server.refused.set(ANNA, [429, 'try_later', 40]);
    expect(await sending(3)).toMatchObject({ cutOff: 'busy', busySeconds: 40 });
  });

  it('is heard also where the phone is full, and can write nothing of it down', async () => {
    const { phone, store, server, sending, ids, states } = await phoneWith(2);
    phone.fault = failing(/INSERT INTO sync_attempt/, 13);
    server.instead = () => ({ answer: 'try_later', reason: 'busy', retry_after_seconds: 90 });
    const busy = { cutOff: 'busy', busySeconds: 90 };
    expect(await sending(2)).toMatchObject({ ending: 'failed', ...busy, putOff: ids });
    server.refused.set(ANNA, [503, 'try_later', 90]);
    expect(await sending(2)).toMatchObject({ ending: 'failed', ...busy });
    expect(await states()).toEqual(['saved', 'saved']);
    // Else no change of them could be opened before the next start of the app.
    expect(store.sending.inFlight.ids()).toEqual([]);
  });
});

describe('a run that is ended from outside', () => {
  it('leaves the households as if it had never asked, whatever the server did with them', async () => {
    const { server, sending, states, attempts, member } = await phoneWith(25);
    const stop = new AbortController();
    server.leaving = (signal) =>
      new Promise((_leaves, fails) => {
        signal.addEventListener('abort', () => fails(new Error('Aborted')));
        stop.abort();
      });
    const before = (await rowsOf(member)).status;
    expect(await sending(20, stop.signal)).toMatchObject({
      ...{ ending: 'failed', cutOff: 'stopped', received: 0, stayed: 0, putOff: [] },
    });
    expect(server.requests).toHaveLength(1);
    expect(server.stored.size).toBe(20);
    expect(await states()).toEqual(all(25, 'saved'));
    expect(await attempts()).toEqual([]);
    expect((await rowsOf(member)).status).toEqual(before);
  });
});

describe('in whose name it is sent', () => {
  const SESSION = `cca_${ANNA}`;
  const CREDENTIAL = `ccu_${ANNA}`;
  const ways = (server: FakeServer) => server.requests.map(({ on }) => on);
  const tokenIsOver = (server: FakeServer) => void server.sessions.clear();

  it.each([
    ['member_switched_off', 'member_inactive'],
    // A locked owner (PA-45).
    ['frozen', 'member_inactive'],
    ['phone_replaced', 'not_bound_phone'],
    ['phone_lost', 'not_bound_phone'],
  ])('is the credential alone after %s, and the households are held', async (code, reason) => {
    const { member, server, sender, ids } = await phoneWith(21);
    server.refused.set(ANNA, [403, code]);
    expect(await sender.runOnce(ANNA)).toMatchObject({ ending: 'all_sent', held: 21 });
    // The very same batch again, and the rest of the run without asking on the session.
    expect(ways(server)).toEqual([SESSION, CREDENTIAL, CREDENTIAL]);
    expect(server.requests[1]?.items).toEqual(server.requests[0]?.items);
    const { records, attempts } = await rowsOf(member);
    expect(records.map(({ id }) => id)).toEqual(ids);
    expect(new Set(records.map(({ state, hold_reason }) => `${state} ${hold_reason}`))).toEqual(
      new Set([`held ${reason}`]),
    );
    // It was one attempt for each of them.
    expect(new Set(attempts.map((row) => row['attempts']))).toEqual(new Set([1]));

    // Another run asks on the session first: the member may be back.
    const { sender: again, server: other } = await phoneWith(1);
    await again.runOnce(ANNA);
    expect(ways(other)).toEqual([SESSION]);
  });

  it('is no second time the credential where that is refused in the same words', async () => {
    const { server, sender, states } = await phoneWith(21);
    server.refused.set(ANNA, [403, 'phone_lost']);
    server.arriving = () => {
      if (server.requests.length < 3) return;
      server.status = 403;
      const message = { kn: 'ಇಲ್ಲ.', en: 'No.' };
      server.reply = () => ({ error: { code: 'phone_lost', message } });
    };
    expect(await sender.runOnce(ANNA)).toMatchObject({ ending: 'failed', held: 20 });
    expect(ways(server)).toEqual([SESSION, CREDENTIAL, CREDENTIAL]);
    expect((await states()).filter((state) => state === 'saved')).toHaveLength(1);
  });

  it('is the credential too when the renewal of the session is what says so', async () => {
    const { server, who, sender } = await phoneWith(1);
    tokenIsOver(server);
    server.refused.set(ANNA, [403, 'member_switched_off']);
    who.renew = () => {
      const message = { kn: 'ಇಲ್ಲ.', en: 'No.' };
      return Promise.reject(new ServerError(403, { code: 'member_switched_off', message }));
    };
    expect(await sender.runOnce(ANNA)).toMatchObject({ ending: 'all_sent', held: 1 });
    expect(ways(server)).toEqual([SESSION, CREDENTIAL]);
  });

  it('is the session as long as it can be renewed, once', async () => {
    const { server, who, sender, states } = await phoneWith(1);
    tokenIsOver(server);
    server.sessions.set('cca_new', ANNA);
    const renew = jest.fn(() => Promise.resolve<string | null>('cca_new'));
    who.renew = renew;
    expect(await sender.runOnce(ANNA)).toMatchObject({ ending: 'all_sent', received: 1 });
    expect(ways(server)).toEqual([SESSION, 'cca_new']);
    expect(renew.mock.calls).toEqual([[SESSION]]);
    expect(await states()).toEqual(['received']);
  });

  it.each<[string, (server: FakeServer, who: SignIns) => void, string[]]>([
    ['the session is over and cannot be renewed', tokenIsOver, [SESSION, CREDENTIAL]],
    [
      'the renewal is refused',
      (server, who) => {
        tokenIsOver(server);
        const message = { kn: 'ಇಲ್ಲ.', en: 'No.' };
        who.renew = () =>
          Promise.reject(new ServerError(401, { code: 'session_expired', message }));
      },
      [SESSION, CREDENTIAL],
    ],
    [
      'the renewed token is refused too',
      (server, who) => {
        tokenIsOver(server);
        who.renew = () => Promise.resolve('cca_new');
      },
      [SESSION, 'cca_new', CREDENTIAL],
    ],
    ['the phone holds no session', (_server, who) => void who.tokens.clear(), [CREDENTIAL]],
  ])('is the credential, and nobody waits for a sign-in, where %s', async (_what, spoil, asked) => {
    const { member, server, who, sender } = await phoneWith(3);
    spoil(server, who);
    expect(await sender.runOnce(ANNA)).toMatchObject({ ending: 'all_sent', received: 0, held: 3 });
    expect(ways(server)).toEqual(asked);
    const { records, status } = await rowsOf(member);
    expect(new Set(records.map(({ hold_reason }) => hold_reason))).toEqual(
      new Set(['no_live_sign_in']),
    );
    expect(status).toMatchObject({ last_run_result: 'all_sent' });
  });

  it.each<[string, (server: FakeServer, who: SignIns) => void, string[]]>([
    [
      'the credential is not on the phone when it is needed',
      (server, who) => {
        server.refused.set(ANNA, [403, 'phone_lost']);
        who.credentials.clear();
      },
      [SESSION],
    ],
    [
      'the credential is refused',
      (server) => {
        server.refused.set(ANNA, [403, 'phone_lost']);
        server.credentials.clear();
      },
      [SESSION, CREDENTIAL],
    ],
  ])('is nobody’s, and the member is to sign in, where %s', async (_what, spoil, asked) => {
    const { member, server, who, sender, states } = await phoneWith(3);
    spoil(server, who);
    expect(await sender.runOnce(ANNA)).toMatchObject({ ending: 'sign_in_needed', received: 0 });
    expect(ways(server)).toEqual(asked);
    expect(server.stored.size).toBe(0);
    expect(await states()).toEqual(all(3, 'saved'));
    expect((await rowsOf(member)).status).toMatchObject({ last_run_result: 'sign_in_needed' });
  });

  it.each([
    [403, 'not_allowed'],
    // The words of a state with another status are not that state.
    [500, 'phone_lost'],
    [409, 'member_switched_off'],
  ])('is never the credential after %i %s', async (status, code) => {
    const { server, sender, states } = await phoneWith(1);
    server.refused.set(ANNA, [status, code]);
    expect(await sender.runOnce(ANNA)).toMatchObject({ ending: 'failed' });
    expect(ways(server)).toEqual([SESSION]);
    expect(await states()).toEqual(['saved']);
  });
});

describe('a change of member during a run', () => {
  /** Anna's run is under way when Bina signs in on the same phone, with a household of her own. */
  async function changing(count: number) {
    const anna = await phoneWith(count);
    const bina = await openStoreOn(anna.phone, BINA);
    await saveAny(bina.store);
    const signInAsBina = async () => {
      anna.who.signIn(BINA);
      // As the local store does it: the file of the member before is closed.
      await anna.member.database.close();
    };
    const untouched = await rowsOf(bina.member);
    const isUntouched = async () => expect(await rowsOf(bina.member)).toEqual(untouched);
    return { ...anna, bina, signInAsBina, isUntouched };
  }

  it('marks nothing when the answer comes after it, and nothing is lost', async () => {
    const { phone, server, sender, signInAsBina, isUntouched } = await changing(3);
    server.leaving = signInAsBina;
    expect(await sender.runOnce(ANNA)).toMatchObject({ memberId: ANNA, ending: 'failed' });
    expect(server.stored.size).toBe(3);
    await isUntouched();
    const again = await openStoreOn(phone);
    const { records, receipts } = await rowsOf(again.member);
    expect(records.map(({ state }) => state)).toEqual(all(3, 'saved'));
    expect(receipts).toEqual([]);
  });

  it('sends the rest on the credential of the member before, and never in the new name', async () => {
    const { phone, server, who, sender, isUntouched } = await changing(21);
    // The file is still open. In the app it is closed by now, and the engine sends the rest.
    server.leaving = () => who.signIn(BINA);
    expect(await sender.runOnce(ANNA)).toMatchObject({ received: 20, held: 1 });
    expect(server.requests.map(({ on, items }) => [on, items.length])).toEqual([
      [`cca_${ANNA}`, 20],
      [`ccu_${ANNA}`, 1],
    ]);
    await isUntouched();
    const { store } = await openStoreOn(phone);
    expect(await store.countByState()).toMatchObject({ saved: 0, received: 20, held: 1 });
  });

  it('never renews with the sign-in of the new member', async () => {
    const { server, who, sender, isUntouched } = await changing(2);
    server.sessions.delete(`cca_${ANNA}`);
    who.renew = () => {
      who.signIn(BINA);
      // As the sign-in service answers for the token of someone who is no longer signed in.
      return Promise.resolve(null);
    };
    expect(await sender.runOnce(ANNA)).toMatchObject({ ending: 'all_sent', held: 2 });
    expect(server.requests.map(({ on }) => on)).toEqual([`cca_${ANNA}`, `ccu_${ANNA}`]);
    await isUntouched();
  });
});

describe('one run at a time', () => {
  it('starts no second one, and finds what was saved during the first', async () => {
    const { store, server, sender, states } = await phoneWith(1);
    const others: unknown[] = [];
    server.arriving = async () => {
      if (server.requests.length > 1) return;
      await saveAny(store);
      others.push(await sender.runOnce(ANNA), await sender.runOnce(BINA));
    };
    expect(await sender.runOnce(ANNA)).toMatchObject({ ending: 'all_sent', received: 2 });
    expect(others).toEqual([null, null]);
    expect(server.requests.map(({ items }) => items.length)).toEqual([1, 1]);
    expect(await states()).toEqual(all(2, 'received'));
  });

  it('looks once more for what was saved after its last look', async () => {
    const { store, server, sender, states } = await phoneWith(1);
    let isLate = true;
    const { noteRun } = store.sending;
    store.sending.noteRun = async (ending) => {
      await noteRun(ending);
      if (!isLate) return;
      isLate = false;
      await saveAny(store);
      expect(await sender.runOnce(ANNA)).toBeNull();
    };
    expect(await sender.runOnce(ANNA)).toMatchObject({ ending: 'all_sent', received: 2 });
    expect(server.requests).toHaveLength(2);
    expect(await states()).toEqual(all(2, 'received'));
  });

  it('asks once where the server puts everything off for ever', async () => {
    const { server, sender, states, attempts } = await phoneWith(25);
    server.instead = () => ({ answer: 'try_later', reason: 'busy' });
    for (let time = 1; time <= 3; time += 1) {
      expect(await sender.runOnce(ANNA)).toMatchObject({ ending: 'some_left', stayed: 20 });
      expect(server.requests).toHaveLength(time);
    }
    expect(await states()).toEqual(all(25, 'saved'));
    expect(await attempts()).toEqual(Array(20).fill(['busy', 0]));
  });

  it('goes on with the others where some stayed, and tries none of them twice', async () => {
    const { server, sender, ids, states } = await phoneWith(45);
    // The twenty oldest are never taken. They hold back none of the later ones.
    const never = new Set(ids.slice(0, 20));
    server.instead = ({ record_id }) =>
      never.has(record_id) ? { answer: 'try_later', reason: 'hash_mismatch' } : null;
    expect(await sender.runOnce(ANNA)).toMatchObject({
      ...{ ending: 'some_left', received: 25, stayed: 20 },
    });
    expect(server.requests.map(({ items }) => items.length)).toEqual([20, 20, 5]);
    expect(await states()).toEqual([...all(20, 'saved'), ...all(25, 'received')]);
  });
});

describe('a change saved while the household is on its way', () => {
  it('is not taken for sent, and stays on the phone', async () => {
    const { store, member, server, sender, ids } = await phoneWith(1);
    const [recordId = ''] = ids;
    let change: { hash: string } | undefined;
    server.leaving = async () => {
      change ??= await saveChange(member, recordId);
    };
    expect(await sender.runOnce(ANNA)).toMatchObject({ ending: 'all_sent', received: 1 });
    expect(server.stored.get(recordId)?.rev).toBe(1);
    expect((await rowsOf(member)).records).toMatchObject([
      { state: 'received', latest_rev: 2, received_rev: 1, change_not_sent: 1 },
    ]);
    expect((await store.readRevision(recordId, 2))?.hash).toBe(change?.hash);
    // The server holds the household, so nobody edits it from a phone any more.
    expect(await sender.runOnce(ANNA)).toMatchObject({ ending: 'all_sent', received: 0 });
    expect(server.requests).toHaveLength(1);
  });

  it('is told apart too where the first receipt was lost', async () => {
    const { member, server, sender, ids } = await phoneWith(1);
    const [recordId = ''] = ids;
    server.leaving = () => Promise.reject(new TypeError('Network request failed'));
    await sender.runOnce(ANNA);
    await saveChange(member, recordId);
    server.leaving = () => undefined;
    expect(await sender.runOnce(ANNA)).toMatchObject({ ending: 'all_sent', received: 1 });
    expect(server.requests.map(({ items }) => items[0]?.rev)).toEqual([1, 2]);
    expect((await rowsOf(member)).records).toMatchObject([
      { state: 'received', latest_rev: 2, received_rev: 1, change_not_sent: 1 },
    ]);
    expect((await rowsOf(member)).receipts).toMatchObject([{ rev: 1, answer: 'already_held' }]);
  });

  it('is what goes where the server has nothing yet', async () => {
    const { member, server, sender, ids } = await phoneWith(1);
    const [recordId = ''] = ids;
    const change = await saveChange(member, recordId);
    expect(await sender.runOnce(ANNA)).toMatchObject({ ending: 'all_sent', received: 1 });
    expect(server.requests[0]?.items).toMatchObject([{ rev: 2, payload_hash: change.hash }]);
    expect((await rowsOf(member)).records).toMatchObject([
      { state: 'received', latest_rev: 2, received_rev: 2, change_not_sent: 0 },
    ]);
  });
});

describe('a run that is stopped', () => {
  /** What is on a phone where a run ended anywhere: each household whole, sent or not. */
  async function isSound(phone: PhoneFolder, server: FakeServer, ids: readonly string[]) {
    const { store, member } = await openStoreOn(phone);
    const { records, receipts } = await rowsOf(member);
    expect(records.map(({ id }) => id)).toEqual(ids);
    const proven = receipts.map(({ record_id }) => record_id);
    const received = records.filter(({ state }) => state === 'received').map(({ id }) => id);
    expect(records.filter(({ state }) => state !== 'saved')).toHaveLength(received.length);
    expect(received).toEqual(proven);
    // Nothing is taken for sent that the server does not hold.
    expect(proven.filter((id) => !server.stored.has(String(id)))).toEqual([]);
    expect(await store.verifyAllHashes()).toEqual({ looked: ids.length, wrong: [] });
    return { store, member, received: received.length };
  }

  it.each([
    ['the app is killed', null],
    ['the storage fails', 10],
    ['the phone is full', 13],
  ])(
    'leaves every household whole and goes on later, whichever step is the last before %s',
    async (_what, code) => {
      const start = await phoneWith(3);
      const steps: string[] = [];
      const whole = start.phone.twin();
      const run = async (phone: PhoneFolder, server: FakeServer) => {
        const { store } = await openStoreOn(phone);
        const who = new SignIns(server);
        who.signIn(ANNA);
        const parts = { recordsOf: () => store, transport: who.transport(), keys: server.keys };
        return () => createSender(parts).runOnce(ANNA);
      };
      const send = await run(whole, new FakeServer());
      whole.fault = (step) => void steps.push(step);
      expect(await send()).toMatchObject({ received: 3 });
      expect(steps.filter((step) => step.endsWith('COMMIT')).length).toBeGreaterThan(3);

      const sent = new Set<number>();
      for (let at = 0; at < steps.length; at += 1) {
        const phone = start.phone.twin();
        const server = new FakeServer();
        const sendAndStop = await run(phone, server);
        let step = -1;
        phone.fault = () => {
          step += 1;
          if (step !== at) return;
          if (code === null) phone.kill();
          else failing(/./, code)(steps[at] ?? '');
        };
        const ended = await sendAndStop();
        phone.fault = () => undefined;
        const { received } = await isSound(phone, server, start.ids);
        sent.add(received);
        // What the run says of itself is true as well.
        expect(ended?.received).toBeLessThanOrEqual(received);

        const sendAgain = await run(phone, server);
        expect(await sendAgain()).toMatchObject({ ending: 'all_sent', received: 3 - received });
        expect((await isSound(phone, server, start.ids)).received).toBe(3);
        expect(server.stored.size).toBe(3);
      }
      // The stops fell before, between and after the receipts.
      expect(sent).toEqual(new Set([0, 1, 2, 3]));
    },
    60_000,
  );
});
