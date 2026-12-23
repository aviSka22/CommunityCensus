/** @jest-environment node */
import type { OpenMember } from '@/storage/member-files';
import { RecordStoreError, type RecordStore } from '@/services/record-store/store';
import {
  ANNA,
  chance,
  finalOf,
  openStoreOn,
  rowsOf,
  saveAny,
} from '@/services/record-store/testing';
import { createSender } from '@/services/sync/sender';
import { FakeServer, SignIns } from '@/services/sync/testing';
import { failing, PhoneFolder } from '@/storage/node/phone';

import { CHIPS } from './member-word';
import { createEntriesRead } from './read';

/** So many random sequences, and so many acts in each. A new phone every so often. */
const SEQUENCES = 1000;
const ACTS = 8;
const ON_ONE_PHONE = 20;

const FULL = 13;
/** The app is ended at one of so many steps of its storage. */
const LONGEST = 40;
const upTo = (most: number) => [...Array(most + 1).keys()];

/** What can happen to a phone, a save or a request. Each stands as often as it comes. */
const HAPPENINGS = [
  ...['save', 'save', 'save', 'save on a full phone', 'change', 'open a change'],
  ...[
    'send',
    'send',
    'send',
    'restart',
    'end the app while it saves',
    'end the app while it sends',
  ],
] as const;
const WAYS = [
  ...['good', 'good', 'cut', 'deaf', 'broken', 'busy for some', 'half an answer', 'signed out'],
  ...['receipts of a stranger', 'receipts for something else', 'changed on the way', 'full'],
  ...['paused by the leader'],
] as const;

/** What all sequences came by. One that never meets a trouble proves nothing of it. */
const met = new Map<string, number>();
const note = (what: string) => met.set(what, (met.get(what) ?? 0) + 1);

async function aPhone(pick: ReturnType<typeof chance>) {
  const phone = new PhoneFolder();
  const server = new FakeServer();
  const who = new SignIns(server);
  who.signIn(ANNA);
  /** What the server itself has signed, as the phone could not have made it up. */
  const signed = new Set<unknown>();
  let way: (typeof WAYS)[number] = 'good';
  let member: OpenMember;
  let store: RecordStore;

  const isUnlucky = ({ record_id }: { readonly record_id: string }) =>
    [...server.stored.keys()].indexOf(record_id) % 3 === 0;
  server.arriving = async () => {
    if (way === 'cut') throw new TypeError();
    if (way === 'changed on the way') await changeOne();
  };
  server.leaving = () => {
    if (way === 'deaf') throw new TypeError();
  };
  server.instead = (_item, at) =>
    way === 'busy for some' && at % 2 === 0 ? { answer: 'try_later', reason: 'busy' } : null;
  server.receipt = (receipt) => ({
    ...receipt,
    ...(way === 'receipts for something else' &&
      isUnlucky(receipt) && { payload_hash: 'f'.repeat(64) }),
  });
  server.answer = (answer) => {
    if (way === 'receipts of a stranger' && isUnlucky(answer) && answer.receipt !== undefined) {
      return { ...answer, receipt: { ...answer.receipt, signature: `${'A'.repeat(86)}==` } };
    }
    signed.add(answer.receipt?.signature);
    return answer;
  };
  const { reply } = server;
  server.reply = (items) => reply(way === 'half an answer' ? items.slice(1) : items);

  async function start(): Promise<void> {
    phone.fault = () => undefined;
    ({ member, store } = await openStoreOn(phone));
  }
  const waitingIds = async () =>
    (await member.database.all<{ id: string }>("SELECT id FROM record WHERE state = 'saved'")).map(
      ({ id }) => id,
    );
  /** Of one that waits. One that is on its way at this moment refuses it. */
  async function openChange(): Promise<string | null> {
    const ids = await waitingIds();
    if (ids.length === 0) return null;
    const id = pick(ids);
    if ((await store.getDraft(id)) !== null) return id;
    try {
      return (await store.openChangeDraft(id)).recordId;
    } catch (error) {
      if (error instanceof RecordStoreError && error.trouble === 'sending') return null;
      throw error;
    }
  }
  async function changeOne(): Promise<void> {
    const id = await openChange();
    if (id !== null) await store.save(id, finalOf({ head_name: pick(['ಒಂದು', 'ಎರಡು']) }));
  }
  async function send(): Promise<void> {
    way = pick(WAYS);
    note(way);
    server.status = way === 'broken' ? 502 : 200;
    if (way === 'full') phone.fault = failing(/INSERT INTO receipt/, FULL);
    if (way === 'signed out') server.sessions.clear();
    if (way === 'paused by the leader') server.refused.set(ANNA, [403, 'member_switched_off']);
    const sender = createSender({
      ...{ recordsOf: () => store, transport: who.transport(), keys: server.keys },
    });
    await sender.runOnce(ANNA);
    server.refused.clear();
    who.signIn(ANNA);
    way = 'good';
  }
  async function endedDuring(act: () => Promise<unknown>): Promise<void> {
    let stepsLeft = pick(upTo(LONGEST));
    phone.fault = () => {
      stepsLeft -= 1;
      if (stepsLeft < 0) phone.kill();
    };
    await act().catch(() => undefined);
    note(stepsLeft < 0 ? 'ended in the middle' : 'came to its end');
    await start();
  }

  const acts: Readonly<Record<(typeof HAPPENINGS)[number], () => Promise<unknown>>> = {
    save: () => saveAny(store),
    'save on a full phone': async () => {
      phone.fault = failing(/INSERT INTO (record|revision)/, FULL);
      await expect(saveAny(store)).rejects.toThrow();
    },
    change: changeOne,
    'open a change': openChange,
    send,
    restart: async () => {
      await member.database.close();
      await start();
    },
    'end the app while it saves': () => endedDuring(() => saveAny(store)),
    'end the app while it sends': () => endedDuring(send),
  };

  /** Those without a receipt that the server signed for bytes that are here, counted by hand. */
  async function withoutReceipt() {
    const { records, revisions, receipts } = await rowsOf(member);
    const isVerified = (id: unknown) =>
      receipts.some(
        ({ record_id, rev, payload_hash, signature }) =>
          record_id === id &&
          signed.has(signature) &&
          revisions.some(
            (one) => one.record_id === id && one.rev === rev && one.hash === payload_hash,
          ),
      );
    return { all: records, waiting: records.filter(({ id }) => !isVerified(id)) };
  }

  await start();
  return {
    async happen(what: (typeof HAPPENINGS)[number]) {
      note(what);
      await acts[what]();
      phone.fault = () => undefined;
    },
    /** What the pages say, and what is so. */
    async look() {
      const { all, waiting } = await withoutReceipt();
      const read = createEntriesRead(store, { keptWaiting: () => 0, othersWaiting: () => 0 });
      const counts = await read.counts();
      const changing = await member.database.all(
        'SELECT 1 FROM draft WHERE record_id IN (SELECT id FROM record)',
      );
      const said = {
        waiting: await read.waiting(),
        listed: (await read.waitingRecords()).map(({ id }) => id).sort(),
        oldest: await read.oldestWaitingAt(),
        own: await read.own(),
        // Under a chip, or in the list of drafts while a change of it is open.
        underChips: CHIPS.reduce((sum, chip) => sum + (chip === 'draft' ? 0 : counts[chip]), 0),
      };
      const so = {
        waiting: waiting.length,
        listed: waiting.map(({ id }) => id as string).sort(),
        oldest: waiting.map((one) => one['first_saved_at'] as string).sort()[0] ?? null,
        own: all.length,
        underChips: all.length - changing.length,
      };
      return { said, so };
    },
    close: () => member.database.close(),
  };
}

it(`counts as waiting what has no verified receipt, in ${SEQUENCES} random sequences`, async () => {
  let looked = 0;
  for (let first = 0; first < SEQUENCES; first += ON_ONE_PHONE) {
    const pick = chance(1800 + first);
    const phone = await aPhone(pick);
    for (let sequence = first; sequence < first + ON_ONE_PHONE; sequence += 1) {
      const done: string[] = [];
      for (let act = 0; act < ACTS; act += 1) {
        const what = pick(HAPPENINGS);
        done.push(what);
        await phone.happen(what);
        const { said, so } = await phone.look();
        expect({ sequence, done, ...said }).toEqual({ sequence, done, ...so });
        looked += 1;
      }
    }
    await phone.close();
  }
  expect(looked).toBe(SEQUENCES * ACTS);
  for (const what of [...HAPPENINGS, ...WAYS, 'ended in the middle', 'came to its end']) {
    expect([what, (met.get(what) ?? 0) > 10]).toEqual([what, true]);
  }
}, 600_000);
