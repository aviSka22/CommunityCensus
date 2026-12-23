/** @jest-environment node */
import type { Phone } from '@/dev/phone';
import { ANNA, chance, finalOf, openStoreOn, PLACE, rowsOf } from '@/services/record-store/testing';
import { FakeServer, TestClock } from '@/services/sync/testing';
import { Killed } from '@/storage/node/phone';

import { appWith, openSendingApp, type SendingApp } from './testing';

/** A hundred kills at each moment, in parts that one test can hold. */
const PARTS = 10;
const KILLS = 10;
const WAITING = 3;

const turn = () => new Promise((resolve) => setImmediate(resolve));
/** Any of the first so many numbers. */
const below = (count: number) => [...Array(count).keys()];

/** Three households wait on Anna's phone, as the app was left. */
let prepared: Phone;
beforeAll(async () => {
  const { phone, app } = await appWith(WAITING);
  expect(() => app.end()).toThrow(Killed);
  prepared = phone;
});

/** The app on her phone, in that state again. The server knows her, and is out of reach so far. */
async function another() {
  const server = new FakeServer();
  server.sessions.set(`cca_${ANNA}`, ANNA);
  const parts = { phone: prepared.twin(), server, clock: new TestClock() };
  server.arriving = () => Promise.reject(new TypeError());
  const app = await openSendingApp(parts);
  server.arriving = () => undefined;
  return { ...parts, app };
}
type Another = Awaited<ReturnType<typeof another>>;

/** The steps of the storage and the key store. The system ends the app at one of them. */
function countSteps({ phone, app }: Another, endAt = Infinity) {
  const seen = { steps: 0, isOver: false };
  phone.disk.fault = () => {
    if (seen.isOver) return;
    if (seen.steps === endAt) {
      seen.isOver = true;
      app.end();
    }
    seen.steps += 1;
  };
  return seen;
}
/** Until it is done, or until the app is ended: then it never is. */
async function doneOr(seen: { readonly isOver: boolean }, work: Promise<unknown>): Promise<void> {
  let isDone = false;
  const done = () => void (isDone = true);
  work.then(done, done);
  while (!seen.isOver && !isDone) await turn();
}

/**
 * What stands on the phone is true: what has a receipt is at the server, in the same bytes, and
 * what has none is Saved. Gives the state of each household.
 */
async function statesOn(phone: Phone, server: FakeServer): Promise<readonly string[]> {
  const { store, member } = await openStoreOn(phone.disk.twin(), ANNA);
  expect((await store.verifyAllHashes()).wrong).toEqual([]);
  const { records, revisions, receipts } = await rowsOf(member);
  await member.database.close();
  for (const { id, state } of records) {
    const receipt = receipts.find(({ record_id }) => record_id === id);
    expect([id, state]).toEqual([id, receipt === undefined ? 'saved' : 'received']);
    if (receipt === undefined) continue;
    const sent = revisions.find(({ record_id }) => record_id === id);
    expect(receipt['payload_hash']).toBe(sent?.['hash']);
    const { bytes } = server.stored.get(String(id)) ?? {};
    expect(bytes?.equals(Buffer.from(sent?.['bytes'] as Uint8Array))).toBe(true);
  }
  return records.map(({ state }) => String(state));
}

/** The next app sends all that was saved, and the server has each of them once. */
async function goesOn({ phone, server, clock }: Another, count: number): Promise<SendingApp> {
  phone.disk.fault = () => undefined;
  server.arriving = () => undefined;
  server.leaving = () => undefined;
  const app = await openSendingApp({ phone, server, clock });
  expect(await statesOn(phone, server)).toEqual(Array(count).fill('received'));
  expect(server.stored.size).toBe(count);
  expect(app.engine.status()).toMatchObject({ waiting: 0, isRunning: false });
  return app;
}

/** How each hundred went, in numbers. */
const isHalf = (states: readonly string[]) => new Set(states).size === 2;

describe('an app that is ended while a household is saved', () => {
  let steps = 0;
  const seen = { saved: 0, drafts: 0 };

  /** A form that is filled in, and its Save. */
  async function filledIn({ app }: Another) {
    const { recordId } = await app.records().createDraft(1, 'meeting');
    await app.records().putPlace(recordId, PLACE);
    const save = () => app.records().save(recordId, finalOf({ head_name: 'ಎನ್. ಮಹೇಶ' }));
    return { recordId, save };
  }
  beforeAll(async () => {
    const parts = await another();
    const { save } = await filledIn(parts);
    const counted = countSteps(parts);
    await save();
    steps = counted.steps;
  });

  it.each(below(PARTS))(
    `has the household or still its form, ${KILLS} times (%i)`,
    async (part) => {
      for (const at of below(KILLS)) {
        const pick = chance(part * KILLS + at);
        const parts = await another();
        const { recordId, save } = await filledIn(parts);
        const ended = countSteps(parts, pick(below(steps)));
        await doneOr(ended, save());
        expect(ended.isOver).toBe(true);

        // With every word or not at all, and never in both places or in neither.
        const { member } = await openStoreOn(parts.phone.disk.twin(), ANNA);
        const { records, revisions } = await rowsOf(member);
        const drafts = await member.database.all<{ id: string }>(
          'SELECT record_id AS id FROM draft',
        );
        await member.database.close();
        const isSaved = records.some(({ id }) => id === recordId);
        expect(revisions.some(({ record_id }) => record_id === recordId)).toBe(isSaved);
        expect(drafts).toEqual(isSaved ? [] : [{ id: recordId }]);
        seen[isSaved ? 'saved' : 'drafts'] += 1;

        const next = await goesOn(parts, isSaved ? WAITING + 1 : WAITING);
        if (isSaved) continue;
        await next.records().save(recordId, finalOf({}));
        await next.quiet();
        expect(parts.server.stored.size).toBe(WAITING + 1);
      }
    },
  );

  it('was ended both before the household was saved and after it', () => {
    expect(seen.saved + seen.drafts).toBe(PARTS * KILLS);
    expect(Math.min(seen.saved, seen.drafts)).toBeGreaterThan(5);
  });
});

describe('an app that is ended while a request is on its way', () => {
  it.each(below(PARTS))(`has every household still Saved, ${KILLS} times (%i)`, async (part) => {
    for (const at of below(KILLS)) {
      const pick = chance(part * KILLS + at);
      const parts = await another();
      const { phone, server, app } = parts;
      const ended = { isOver: false };
      const end = async () => {
        for (let left = pick(below(6)); left > 0; left -= 1) await turn();
        ended.isOver = true;
        app.end();
      };
      // Before the server has any of them, or once it has them all.
      const isAfter = at % 2 === 1;
      if (isAfter) server.leaving = end;
      else server.arriving = end;
      await doneOr(ended, app.triggers.syncNow());
      expect(ended.isOver).toBe(true);
      expect(server.stored.size).toBe(isAfter ? WAITING : 0);
      expect(await statesOn(phone, server)).toEqual(Array(WAITING).fill('saved'));
      await goesOn(parts, WAITING);
    }
  });
});

describe('an app that is ended while the receipts are written', () => {
  let steps = 0;
  const seen = { none: 0, some: 0, all: 0 };

  /** From the moment on that the answer has left the server. */
  const send = async (parts: Another, endAt?: number) => {
    let counted: ReturnType<typeof countSteps> | null = null;
    parts.server.leaving = () => void (counted ??= countSteps(parts, endAt));
    const ended = {
      get isOver() {
        return counted?.isOver ?? false;
      },
    };
    await doneOr(ended, parts.app.triggers.syncNow());
    return counted as ReturnType<typeof countSteps> | null;
  };
  beforeAll(async () => {
    steps = (await send(await another()))?.steps ?? 0;
  });

  it.each(below(PARTS))(
    `calls none sent without its receipt, ${KILLS} times (%i)`,
    async (part) => {
      for (const at of below(KILLS)) {
        const pick = chance(part * KILLS + at);
        const parts = await another();
        const ended = await send(parts, pick(below(steps)));
        expect(ended?.isOver).toBe(true);
        const states = await statesOn(parts.phone, parts.server);
        expect(states).toHaveLength(WAITING);
        seen[isHalf(states) ? 'some' : states[0] === 'saved' ? 'none' : 'all'] += 1;
        await goesOn(parts, WAITING);
      }
    },
  );

  it('was ended before, between and after the receipts', () => {
    expect(seen.none + seen.some + seen.all).toBe(PARTS * KILLS);
    expect(Math.min(seen.none, seen.some, seen.all)).toBeGreaterThan(5);
  });
});
