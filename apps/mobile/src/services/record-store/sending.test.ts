/** @jest-environment node */
import { currentName, type OpenMember } from '@/storage/member-files';
import { STEPS } from '@/storage/migrations/steps';
import { nodeSha256 } from '@/storage/node';
import { failing, Killed, PhoneFolder } from '@/storage/node/phone';
import type { Clock } from '@/storage/ports';

import { MoveRefused } from './moves';
import type { Outgoing, Taken } from './sending';
import { openToBeSent, RecordStoreError, type Changed, type RecordStore } from './store';
import {
  ANNA,
  NOW,
  openStoreOn,
  rowsOf,
  saveChange,
  saveOne,
  syntheticHouseholds,
} from './testing';
import type { VerifiedReceipt } from './types';

const households = syntheticHouseholds(4);

/** As the checks of the sender would let it through. */
const receiptFor = ({ recordId, rev, hash }: Outgoing, ledgerNo = 1042) =>
  ({
    record_id: recordId,
    rev,
    payload_hash: hash,
    ledger_no: ledgerNo,
    ledger_epoch: 1,
    server_time: '2027-03-08T06:12:49.120000Z',
    key_id: '21fe31dfa154a261',
    signature: 'c2lnbmVk',
  }) as VerifiedReceipt;
const RECEIVED: Taken = { to: 'received', answer: 'received', holdReason: null };
const HELD: Taken = { to: 'held', answer: 'held', holdReason: 'member_inactive' };

async function phoneWith(
  count: number,
  phone = new PhoneFolder(),
  steps = STEPS,
  clock: Clock = { now: () => NOW },
) {
  const opened = await openStoreOn(phone, ANNA, steps, clock);
  const saved: Outgoing[] = [];
  for (const one of households.slice(0, count)) {
    const { recordId, rev, hash, bytes } = await saveOne(opened.store, one);
    saved.push({ recordId, rev, hash, bytes });
  }
  return { ...opened, phone, saved, first: saved[0] as Outgoing };
}

describe('what waits to be sent', () => {
  it('comes the oldest first, each in the bytes of its newest revision', async () => {
    const { store, member, saved } = await phoneWith(4);
    const [first, second, third, fourth] = saved as [Outgoing, Outgoing, Outgoing, Outgoing];
    // The clock of a phone can go back, so the last one saved can be the oldest.
    await member.database.write((transaction) =>
      transaction.run(
        "UPDATE record SET first_saved_at = '2027-03-01T05:46:03Z' WHERE id = ?",
        fourth.recordId,
      ),
    );
    const changed = await saveChange(member, second.recordId);
    expect(changed.rev).toBe(2);
    expect(await store.sending.pick(20)).toEqual([fourth, first, changed, third]);
    expect(await store.sending.pick(2)).toEqual([fourth, first]);
  });

  it('is only what has no receipt, and picking it writes nothing', async () => {
    const { store, member, saved } = await phoneWith(4);
    const [first, second, third, fourth] = saved as [Outgoing, Outgoing, Outgoing, Outgoing];
    const before = await rowsOf(member);
    expect(await store.sending.pick(20)).toHaveLength(4);
    expect(await rowsOf(member)).toEqual(before);
    await store.sending.keep(receiptFor(first, 1), RECEIVED);
    await store.sending.keep(receiptFor(second, 2), HELD);
    await member.database.write((transaction) =>
      transaction.run("UPDATE record SET state = 'secured' WHERE id = ?", third.recordId),
    );
    expect(await store.sending.pick(20)).toEqual([fourth]);
    expect(await store.countByState()).toEqual({
      ...{ saved: 1, received: 1, held: 1, secured: 1, trimmed: 0 },
    });
  });
});

describe('a request', () => {
  const ids = (outgoing: readonly Outgoing[]) => outgoing.map(({ recordId }) => recordId);

  it('leaves out what this run has tried, and goes on with the next in their order', async () => {
    const { store, saved } = await phoneWith(4);
    const [first, second, third, fourth] = ids(saved) as [string, string, string, string];
    const { pick } = store.sending;
    expect(ids(await pick(2, { except: new Set([first]) }))).toEqual([second, third]);
    expect(ids(await pick(2, { except: new Set([first, second, third]) }))).toEqual([fourth]);
    expect(await pick(2, { except: new Set(ids(saved)) })).toEqual([]);
    // What was tried in another file says nothing here.
    expect(ids(await pick(20, { except: new Set(['none']) }))).toEqual(ids(saved));
  });

  it('holds no more bytes than it may, and always one household', async () => {
    const { store, saved } = await phoneWith(4);
    const sizes = saved.map(({ bytes }) => bytes.length);
    const [first, second, third, fourth] = sizes as [number, number, number, number];
    const { pick } = store.sending;
    const most = async (bytes: number) => (await pick(20, { bytes })).length;
    expect(await most(first + second + third + fourth)).toBe(4);
    expect(await most(first + second + third + fourth - 1)).toBe(3);
    expect(await most(first + second)).toBe(2);
    expect(await most(first + second - 1)).toBe(1);
    expect(await most(1)).toBe(1);
    expect(ids(await pick(3, { bytes: 1, except: new Set(ids(saved).slice(0, 2)) }))).toEqual([
      saved[2]?.recordId,
    ]);
  });

  it('takes no household whose stored bytes are not the ones that Save wrote', async () => {
    const { store, member, saved } = await phoneWith(2);
    const damaged = saved[1]?.recordId ?? '';
    await member.database.write(async (transaction) => {
      await transaction.run('DROP TRIGGER revision_never_updated');
      await transaction.run(
        "UPDATE revision SET bytes = CAST(bytes || x'20' AS BLOB) WHERE record_id = ?",
        damaged,
      );
    });
    const picked = await store.sending.pick(20);
    expect(await Promise.all(picked.map(store.sending.isWhole))).toEqual([true, false]);
  });
});

describe('a receipt that passed the checks', () => {
  it('is stored with the state that it proves', async () => {
    const { store, member, saved } = await phoneWith(2);
    const [first, second] = saved as [Outgoing, Outgoing];
    await store.sending.keep(receiptFor(first, 1042), RECEIVED);
    await store.sending.keep(receiptFor(second, 1043), HELD);
    const { records, receipts, attempts } = await rowsOf(member);
    expect(records).toMatchObject([
      { state: 'received', received_rev: 1, hold_reason: null, change_not_sent: 0 },
      { state: 'held', received_rev: 1, hold_reason: 'member_inactive', change_not_sent: 0 },
    ]);
    expect(receipts).toEqual([
      { ...receiptFor(first, 1042), answer: 'received', stored_at: '2027-03-08T05:46:03Z' },
      { ...receiptFor(second, 1043), answer: 'held', stored_at: '2027-03-08T05:46:03Z' },
    ]);
    expect(attempts).toMatchObject([{ last_answer: 'received' }, { last_answer: 'held' }]);
    expect((await store.verifyAllHashes()).wrong).toEqual([]);
  });

  it('says so when it is for less than what the phone holds by now', async () => {
    const { store, member, first } = await phoneWith(1);
    expect(await store.sending.pick(20)).toEqual([first]);
    // The request is on its way, and the member saves a change.
    const change = await saveChange(member, first.recordId);
    await store.sending.keep(receiptFor(first), RECEIVED);
    expect((await rowsOf(member)).records).toMatchObject([
      { state: 'received', latest_rev: 2, received_rev: 1, change_not_sent: 1 },
    ]);
    const kept = await store.readRevision(first.recordId, 2);
    expect(kept).toMatchObject({ hash: change.hash, bytes: change.bytes });
  });

  it('changes nothing where the household is not one that waits', async () => {
    const { store, member, first } = await phoneWith(1);
    await store.sending.keep(receiptFor(first), HELD);
    const before = await rowsOf(member);
    for (const [ledgerNo, taken] of [
      [1042, HELD],
      [1043, HELD],
      [1043, RECEIVED],
    ] as const) {
      await expect(store.sending.keep(receiptFor(first, ledgerNo), taken)).rejects.toThrow(
        MoveRefused,
      );
    }
    expect(await rowsOf(member)).toEqual(before);
  });

  it('changes nothing where it is for something that is not here', async () => {
    const { store, member, saved } = await phoneWith(2);
    const [first, second] = saved as [Outgoing, Outgoing];
    const before = await rowsOf(member);
    for (const other of [
      { ...first, recordId: 'none' },
      { ...first, rev: 2 },
      { ...first, hash: second.hash },
      { ...first, recordId: second.recordId },
    ]) {
      await expect(store.sending.keep(receiptFor(other), RECEIVED)).rejects.toThrow();
    }
    expect(await rowsOf(member)).toEqual(before);
  });

  it('goes with the state or not at all, whichever step is the last', async () => {
    const steps: string[] = [];
    const whole = await phoneWith(1);
    whole.phone.fault = (step) => void steps.push(step);
    await whole.store.sending.keep(receiptFor(whole.first), RECEIVED);
    const commit = steps.indexOf(`${currentName(ANNA)}: COMMIT`);
    expect(commit).toBe(steps.length - 1);
    expect(commit).toBeGreaterThan(3);

    for (const code of [null, 10, 13]) {
      for (let at = 0; at <= commit; at += 1) {
        const { store, member, phone, first } = await phoneWith(1);
        const before = await rowsOf(member);
        let step = -1;
        phone.fault = () => {
          step += 1;
          if (step !== at) return;
          if (code === null) phone.kill();
          else failing(/./, code)(steps[at] ?? '');
        };
        await expect(store.sending.keep(receiptFor(first), RECEIVED)).rejects.toThrow(
          code === null ? Killed : RecordStoreError,
        );
        phone.fault = () => undefined;
        const after = code === null ? await openStoreOn(phone) : { store, member };
        expect(await rowsOf(after.member)).toEqual(before);
        // It is asked for again, and the same receipt comes back.
        expect(await after.store.sending.pick(20)).toEqual([first]);
        await after.store.sending.keep(receiptFor(first), { ...RECEIVED, answer: 'already_held' });
        expect((await rowsOf(after.member)).receipts).toHaveLength(1);
      }
    }
  });
});

describe('an attempt that failed', () => {
  const row = async ({ database }: OpenMember) =>
    (await database.all<Record<string, unknown>>('SELECT * FROM sync_attempt'))[0];
  const busy = { code: 'busy', countsAgainstIt: false };
  const refused = { code: 'too_large', countsAgainstIt: true };

  it('leaves the household as it was, and is written down', async () => {
    const { store, member, first } = await phoneWith(1);
    const before = await rowsOf(member);
    await store.sending.noteFailure([first.recordId], refused);
    expect(await rowsOf(member)).toEqual({
      ...before,
      attempts: [
        {
          record_id: first.recordId,
          attempts: 1,
          consecutive_failures: 1,
          last_attempt_at: '2027-03-08T05:46:03Z',
          next_attempt_at: null,
          last_answer: 'too_large',
        },
      ],
    });
  });

  it('counts in a row only where it was the household’s own', async () => {
    const { store, member, first } = await phoneWith(1);
    const seen: unknown[] = [];
    for (const failure of [busy, refused, refused, busy, refused]) {
      await store.sending.noteFailure([first.recordId], failure);
      const { attempts, consecutive_failures, last_answer } = (await row(member)) ?? {};
      seen.push([attempts, consecutive_failures, last_answer]);
    }
    expect(seen).toEqual([
      [1, 0, 'busy'],
      [2, 1, 'too_large'],
      [3, 2, 'too_large'],
      [4, 2, 'busy'],
      [5, 3, 'too_large'],
    ]);
    await store.sending.keep(receiptFor(first), RECEIVED);
    expect(await row(member)).toMatchObject({
      attempts: 6,
      consecutive_failures: 0,
      last_answer: 'received',
    });
  });

  it('is counted apart where a receipt failed a check', async () => {
    const { store, member, saved } = await phoneWith(3);
    const ids = saved.map(({ recordId }) => recordId);
    await store.sending.noteFailure(ids, busy);
    expect((await rowsOf(member)).status).not.toHaveProperty('failed_receipts');
    const failure = { code: 'receipt_signature', countsAgainstIt: true, isReceipt: true };
    await store.sending.noteFailure(ids.slice(0, 1), failure);
    await store.sending.noteFailure(ids.slice(1, 2), failure);
    const { status, attempts, records } = await rowsOf(member);
    expect(status).toMatchObject({ failed_receipts: '2' });
    expect(attempts).toHaveLength(3);
    expect(new Set(records.map(({ state }) => state))).toEqual(new Set(['saved']));
  });
});

describe('a household that is refused each time', () => {
  const HOUR = 60 * 60 * 1000;
  const refused = { code: 'too_large', countsAgainstIt: true };
  const without = { code: 'out_of_reach', countsAgainstIt: false };

  /** Two households, and a clock that the test moves. */
  async function phoneWithClock() {
    let at = NOW.getTime();
    const clock = { now: () => new Date(at) };
    const phone = await phoneWith(2, new PhoneFolder(), STEPS, clock);
    const [first, second] = phone.saved.map(({ recordId }) => recordId) as [string, string];
    const { sending } = phone.store;
    return {
      ...phone,
      ...{ first, second, clock },
      pass: (ms: number) => (at += ms),
      fail: async (times: number, failure = refused) => {
        for (let time = 0; time < times; time += 1) await sending.noteFailure([first], failure);
      },
      waits: async () => (await sending.pick(20)).map(({ recordId }) => recordId),
      flags: async () =>
        (await rowsOf(phone.member)).records.map(({ stuck }) => stuck as unknown as number),
    };
  }

  it('is stuck after its fifth failure in a row, and then waits for an hour each time', async () => {
    const { store, first, second, pass, fail, waits, flags } = await phoneWithClock();
    await fail(4);
    expect([await flags(), await waits()]).toEqual([
      [0, 0],
      [first, second],
    ]);
    expect(await store.sending.nextDue()).toBeNull();
    await fail(1);
    expect([await flags(), await waits()]).toEqual([[1, 0], [second]]);
    expect(await store.sending.nextDue()).toBe('2027-03-08T06:46:03Z');
    for (let hour = 1; hour <= 3; hour += 1) {
      pass(HOUR - 1000);
      expect(await waits()).toEqual([second]);
      pass(1000);
      // It has kept its place in the queue: the oldest goes first.
      expect(await waits()).toEqual([first, second]);
      await fail(1);
      expect(await waits()).toEqual([second]);
    }
    expect(await store.countWaiting()).toBe(2);
  });

  it('is stuck no more once the server has it, and counts from the beginning', async () => {
    const { store, member, saved, first, pass, fail, flags } = await phoneWithClock();
    await fail(5);
    pass(HOUR);
    await store.sending.keep(receiptFor(saved[0] as Outgoing), RECEIVED);
    expect(await flags()).toEqual([0, 0]);
    const { attempts } = await rowsOf(member);
    expect(attempts).toMatchObject([
      { record_id: first, attempts: 6, consecutive_failures: 0, next_attempt_at: null },
    ]);
    expect(await store.sending.nextDue()).toBeNull();
  });

  it('is never stuck for what was not its own fault', async () => {
    const { first, second, fail, waits, flags } = await phoneWithClock();
    await fail(20, without);
    expect([await flags(), await waits()]).toEqual([
      [0, 0],
      [first, second],
    ]);
    // Nor is its hour put off by a request that reached nobody.
    await fail(5);
    await fail(1, without);
    expect(await waits()).toEqual([second]);
  });

  it('names its hour in a file that was set aside also where a change of it is open', async () => {
    const { store, member, clock, first, second, pass, fail } = await phoneWithClock();
    await store.openChangeDraft(first);
    await fail(5);
    expect(await store.sending.nextDue()).toBeNull();
    const { sending: kept } = openToBeSent({ member, isKept: true, clock, sha256: nodeSha256 });
    const waits = async () => (await kept.pick(20)).map(({ recordId }) => recordId);
    expect(await kept.nextDue()).toBe('2027-03-08T06:46:03Z');
    expect(await waits()).toEqual([second]);
    pass(HOUR);
    expect(await waits()).toEqual([first, second]);
  });

  it('waits an hour at the most, also where the clock of the phone goes back', async () => {
    const { store, first, second, pass, fail, waits } = await phoneWithClock();
    const YEARS = 3 * 365 * 24 * HOUR;
    pass(YEARS);
    await fail(5);
    expect(await waits()).toEqual([second]);
    pass(-YEARS);
    expect(await waits()).toEqual([first, second]);
    expect(await store.sending.nextDue()).toBeNull();
  });
});

it('sends from a file of the first structure too, and writes no attempts there', async () => {
  const { store, member, saved } = await phoneWith(2, new PhoneFolder(), STEPS.slice(0, 1));
  expect(member.structure).toBe(1);
  const [first, second] = saved as [Outgoing, Outgoing];
  const failure = { code: 'receipt_rev', countsAgainstIt: true, isReceipt: true };
  await store.sending.noteFailure([first.recordId, second.recordId], failure);
  await store.sending.keep(receiptFor(first), RECEIVED);
  await store.sending.noteRun('some_left');
  const { records, status } = await rowsOf(member);
  expect(records.map(({ state }) => state)).toEqual(['received', 'saved']);
  expect(status).toMatchObject({ failed_receipts: '2', last_run_result: 'some_left' });
  // Nothing there says how often it failed, so it is never held back.
  for (let time = 0; time < 6; time += 1) {
    await store.sending.noteFailure([second.recordId], failure);
  }
  expect(await store.sending.pick(20)).toEqual([second]);
  expect(await store.sending.nextDue()).toBeNull();
});

it('knows what a receipt is checked against, and the epoch that the phone goes by', async () => {
  const { store, member, first } = await phoneWith(1);
  const change = await saveChange(member, first.recordId);
  const revisions = [first, change].map(({ rev, hash }) => ({ rev, hash }));
  expect(await store.sending.known(first.recordId)).toEqual({
    revisions,
    ledgerEpoch: 1,
    floors: {},
  });
  await member.database.write((transaction) =>
    transaction.run(
      `INSERT INTO phone_status (key, value)
       VALUES ('ledger_epoch', '3'), ('epoch_floors', '{"2":700,"3":900}')`,
    ),
  );
  const known = { ledgerEpoch: 3, floors: { '2': 700, '3': 900 } };
  expect(await store.sending.known(first.recordId)).toEqual({ revisions, ...known });
  expect(await store.sending.known('none')).toEqual({ revisions: [], ...known });
});

it('knows the newest time of the server that stands in a receipt', async () => {
  const { store, saved } = await phoneWith(3);
  const { sending } = store;
  expect(await sending.serverTime()).toBeNull();
  const times = ['2027-03-08T06:12:49Z', '2027-05-02T06:00:00Z', '2027-04-01T06:00:00Z'];
  for (const [at, server_time] of times.entries()) {
    await sending.keep({ ...receiptFor(saved[at] as Outgoing), server_time }, RECEIVED);
  }
  expect(await sending.serverTime()).toBe(times[1]);
});

it('tells after a request what waits now, and how a run ended', async () => {
  const { store, member, index, first } = await phoneWith(2);
  const waiting = () => index.of(ANNA).files.map((file) => file.waiting);
  const told: Changed[] = [];
  const stop = (store as RecordStore).subscribe((what) => told.push(what));
  await store.sending.keep(receiptFor(first), RECEIVED);
  expect([waiting(), told]).toEqual([[2], []]);
  await store.sending.noteRequest();
  expect([waiting(), told]).toEqual([[1], ['records']]);
  stop();
  for (const ending of ['some_left', 'all_sent'] as const) {
    await store.sending.noteRun(ending);
    expect((await rowsOf(member)).status).toMatchObject({
      last_run_at: '2027-03-08T05:46:03Z',
      last_run_result: ending,
    });
  }
});

it('keeps the notes of the engine from one start of the app to the next, and gives no others', async () => {
  const { store, phone } = await phoneWith(1);
  const { sending } = store;
  expect(await sending.notes()).toEqual({});
  await sending.note({ batch_size: '10', wait_step: '2', sync_paused: 'server_busy' });
  await sending.note({ sync_paused: null, sending_on_credential: 'session_expired' });
  await sending.noteRun('failed');
  const noted = {
    ...{ batch_size: '10', wait_step: '2', sending_on_credential: 'session_expired' },
    ...{ last_run_at: '2027-03-08T05:46:03Z', last_run_result: 'failed' },
  };
  expect(await sending.notes()).toEqual(noted);
  expect(() => phone.kill()).toThrow(Killed);
  const { store: again } = await openStoreOn(phone);
  expect(await again.sending.notes()).toEqual(noted);
});
