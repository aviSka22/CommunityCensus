/** @jest-environment node */
import {
  killedAtEachStep,
  rowsIn,
  rowsOf,
  saveAny,
  saveChange,
} from '@/services/record-store/testing';
import { STEPS } from '@/storage/migrations/steps';
import { failing, PhoneFolder } from '@/storage/node/phone';

import type { CheckinAnswer } from './answer-part';
import { openToCheckIn } from './checkin-testing';
import type { FakeServer } from './testing';
import { dueToTrim } from './trim';
import {
  ALL,
  bytesOn,
  checkIn,
  DAY,
  heldFor,
  HOUR,
  markerFor,
  MINUTE,
  openSecured,
  serverTime,
  statesOn,
} from './trim-testing';

/** Two households, for each of which one more check-in is all that is missing. */
async function openDue() {
  const opened = await openSecured({});
  const [one, other] = opened.ids as [string, string];
  await opened.checkIn(7 * DAY);
  expect(await dueToTrim(opened.member.database, 7, 500)).toHaveLength(2);
  return { ...opened, one, other };
}
type Due = Awaited<ReturnType<typeof openDue>>;
const LATER = 7 * DAY + MINUTE;

const OPENS_A_CHANGE = `INSERT INTO draft
  (record_id, base_rev, form_version, step, answers, created_at, updated_at)
  VALUES (?, 1, 1, 'review', '{}', 't', 't')`;

describe('change-not-sent-kept: a household of which something stands on this phone alone', () => {
  it.each<[string, (due: Due) => Promise<unknown>]>([
    ['has a newer revision', ({ member, one }) => saveChange(member, one)],
    [
      'has a change that was not sent',
      ({ member, one }) =>
        member.database.write(({ run }) =>
          run('UPDATE record SET change_not_sent = 1 WHERE id = ?', one),
        ),
    ],
    [
      'is being changed',
      ({ member, one }) => member.database.write(({ run }) => run(OPENS_A_CHANGE, one)),
    ],
  ])('%s, and keeps every byte, whenever that began', async (_what, changeIt) => {
    // Before the server is asked: then it is not asked about this one.
    const before = await openDue();
    await changeIt(before);
    const bytes = await bytesOn(before.member);
    expect(await before.checkIn(LATER)).toEqual({ asked: [before.other], changed: ['records'] });
    // And while the request is on its way: the server says that it holds it, and it stays.
    const meanwhile = await openDue();
    const { asked } = await meanwhile.checkIn(LATER, { meanwhile: () => changeIt(meanwhile) });
    expect(asked).toEqual([meanwhile.one, meanwhile.other]);

    for (const { member, one, other } of [before, meanwhile]) {
      expect(await statesOn(member)).toEqual({ [one]: 'secured', [other]: 'trimmed' });
      expect((await bytesOn(member)).every((row) => row.record_id === one)).toBe(true);
    }
    expect(await bytesOn(before.member)).toEqual(
      bytes.filter((row) => row.record_id === before.one),
    );
  });

  it('is the one whose reply was lost before it was changed, and it is never asked about', async () => {
    const opened = await openToCheckIn();
    const { store, member, server } = opened;
    const { recordId } = await saveAny(store);
    server.leaving = () => {
      throw new TypeError();
    };
    await expect(opened.send()).rejects.toThrow('failed');
    server.leaving = () => undefined;
    await saveChange(member, recordId);
    await opened.send();
    await opened.hear({ secured: markerFor(server.current, ALL) }, server.keys);
    const [record] = (await rowsOf(member)).records;
    expect(record).toMatchObject({ state: 'secured', change_not_sent: 1, received_rev: 1 });
    const bytes = await bytesOn(member);
    expect(bytes.map(({ rev }) => rev)).toEqual([1, 2]);
    for (const after of [7 * DAY, 60 * DAY, 400 * DAY]) {
      expect(await checkIn(opened, after)).toEqual({ asked: [], changed: [] });
    }
    expect(await bytesOn(member)).toEqual(bytes);
  });
});

type Spoil = (answer: CheckinAnswer, server: FakeServer, ids: readonly string[]) => CheckinAnswer;
const withHeld = (change: (held: NonNullable<CheckinAnswer['held']>) => object): Spoil =>
  function spoilt(answer) {
    if (!answer.held) throw new Error('The server was asked about nothing.');
    return { ...answer, held: change(answer.held) as CheckinAnswer['held'] };
  };
/** The list as the server signs it, but at another time or of other households. */
const signedAnew =
  (after: number, names = (record: { record_id: string; payload_hash: string }) => record): Spoil =>
  (answer, { current }) => ({
    ...answer,
    held: heldFor(current, serverTime(after), (answer.held?.records ?? []).map(names)),
  });

describe('what the server did not sign for this very answer', () => {
  it.each<[string, Spoil]>([
    ['there is no list', ({ held: _none, ...answer }) => answer],
    ['the list is empty of everything', withHeld(() => ({}))],
    ['it is not signed', withHeld(({ signature: _none, ...held }) => held)],
    ['its signature is empty', withHeld((held) => ({ ...held, signature: '' }))],
    ['its signature is of nobody', withHeld((held) => ({ ...held, signature: 'c2lnbmVk' }))],
    ['its key is unknown', withHeld((held) => ({ ...held, key_id: '0'.repeat(16) }))],
    [
      'its key is one that nobody knows',
      (answer, server) => ({
        ...answer,
        held: heldFor(
          { ...server.current, secret: new Uint8Array(32).fill(7) },
          answer.server_time,
          answer.held?.records ?? [],
        ),
      }),
    ],
    [
      'a name was put into it',
      withHeld((held) => ({ ...held, records: [...held.records, ...held.records] })),
    ],
    ['a name was taken out of it', withHeld((held) => ({ ...held, records: [] }))],
    ['it is the one of a minute ago', signedAnew(LATER - MINUTE)],
    ['it is for a later answer', signedAnew(LATER + MINUTE)],
  ])('changes nothing: %s', async (_what, spoil) => {
    const { member, server, ids, checkIn: ask } = await openDue();
    const before = await rowsOf(member);
    const spoilt = (answer: CheckinAnswer) => spoil(answer, server, ids);
    expect(await ask(LATER, { spoil: spoilt })).toEqual({ asked: ids, changed: [] });
    const { status, ...rows } = await rowsOf(member);
    expect(rows).toEqual({
      ...{ records: before.records, revisions: before.revisions },
      ...{ receipts: before.receipts, attempts: before.attempts },
    });
    expect(status['server_time']).toBe(serverTime(LATER));
    // The next answer is as it should be, and both go.
    expect(await ask(LATER + MINUTE)).toEqual({ asked: ids, changed: ['records'] });
    expect(await bytesOn(member)).toEqual([]);
  });

  it('changes nothing where the clock of the server went back behind the trim time', async () => {
    const { member, ids, checkIn: ask } = await openDue();
    const bytes = await bytesOn(member);
    // What was heard last stays, and by it they are due. The signed time says that they are not.
    expect(await ask(7 * DAY - MINUTE)).toEqual({ asked: ids, changed: [] });
    expect(await bytesOn(member)).toEqual(bytes);
    expect(new Set(Object.values(await statesOn(member)))).toEqual(new Set(['secured']));
    expect((await ask(LATER)).changed).toEqual(['records']);
  });
});

describe('what the server does not hold by its own word', () => {
  const another = (records: { record_id: string; payload_hash: string }) => ({
    ...records,
    payload_hash: 'f'.repeat(64),
  });
  const ofAnotherPhone = (records: { payload_hash: string }) => ({
    ...records,
    record_id: 'a household of another phone',
  });
  it.each([
    ['the list names it at another hash', signedAnew(LATER, another)],
    ['the list names only households of another phone', signedAnew(LATER, ofAnotherPhone)],
  ])('is never trimmed, and goes again: %s', async (_what, spoil) => {
    const { member, server, store, ids, send, checkIn: ask } = await openDue();
    const bytes = await bytesOn(member);
    const answer = (given: CheckinAnswer) => spoil(given, server, ids);
    expect(await ask(LATER, { spoil: answer })).toEqual({ asked: ids, changed: ['saved'] });
    expect(await bytesOn(member)).toEqual(bytes);
    const { records, receipts } = await rowsOf(member);
    for (const record of records) {
      expect(record).toMatchObject({ state: 'saved', resend_rev: 1, trim_at: null });
    }
    expect(await store.countWaiting()).toBe(2);
    // The server has them after all. It says so with the very receipts that stand here.
    await send();
    expect((await rowsOf(member)).receipts).toEqual(receipts);
    for (const record of (await rowsOf(member)).records) {
      expect(record).toMatchObject({ state: 'received', resend_rev: null, received_rev: 1 });
    }
  });

  it('is only what this request has asked about', async () => {
    const { member, server, store, send, checkIn: ask } = await openDue();
    const { recordId: young } = await saveAny(store);
    await send();
    await ask(LATER, {
      spoil: (answer) => ({ ...answer, secured: markerFor(server.current, ALL + 1) }),
    });
    expect(await statesOn(member)).toMatchObject({ [young]: 'secured' });
    const due = LATER + 7 * DAY;
    // This answer makes it due. The server was not asked about it, so that it is silent says nothing.
    expect(await ask(due)).toEqual({ asked: [], changed: [] });
    expect(await statesOn(member)).toMatchObject({ [young]: 'secured' });
    expect(await ask(due)).toEqual({ asked: [young], changed: ['records'] });
  });

  it('is not what this very answer makes due, though its list names others', async () => {
    const { member, server, store, ids, send, hear, checkIn: ask } = await openDue();
    const { recordId: young } = await saveAny(store);
    await send();
    const secured = markerFor(server.current, ALL + 1);
    await hear({ secured, server_time: serverTime(7 * DAY) }, server.keys);
    // By the time of this answer the young one could go too. The server was not asked about it.
    expect(await ask(14 * DAY)).toEqual({ asked: ids, changed: ['records'] });
    expect(await statesOn(member)).toMatchObject({ [young]: 'secured' });
    expect(await ask(14 * DAY)).toEqual({ asked: [young], changed: ['records'] });
  });
});

describe('trim-timing: the time', () => {
  it('is that of the server: 7 days after the marker, and not a millionth of a second before', async () => {
    const { member, ids, checkIn: ask } = await openSecured({});
    const [record] = (await rowsOf(member)).records;
    expect(record).toMatchObject({ trim_at: '2027-03-15T06:12:49.120000Z' });
    for (const after of [MINUTE, 6 * DAY + 23 * HOUR]) {
      expect(await ask(after)).toEqual({ asked: [], changed: [] });
    }
    const almost = (answer: CheckinAnswer) => ({
      ...answer,
      server_time: '2027-03-15T06:12:49.119999Z',
    });
    await ask(7 * DAY, { spoil: almost });
    expect(await dueToTrim(member.database, 7, 500)).toEqual([]);
    // Now it is time. The server is asked at the next check-in, and nothing goes before that.
    expect(await ask(7 * DAY)).toEqual({ asked: [], changed: [] });
    expect(await bytesOn(member)).toHaveLength(2);
    expect(await ask(7 * DAY)).toEqual({ asked: ids, changed: ['records'] });
    expect(await bytesOn(member)).toEqual([]);
  });

  it('clock-forward-no-trim: is never that of the phone, wherever its clock is put', async () => {
    const { member, clock, ids, checkIn: ask } = await openSecured({});
    for (const day of ['2027-04-07', '2099-01-01', '1999-01-01']) {
      clock.time = new Date(`${day}T06:12:50Z`);
      expect(await dueToTrim(member.database, 7, 500)).toEqual([]);
      expect(await ask(6 * DAY)).toEqual({ asked: [], changed: [] });
    }
    expect(await bytesOn(member)).toHaveLength(2);
    // Behind by many years, it holds back nothing either.
    await ask(7 * DAY);
    expect(await ask(LATER)).toEqual({ asked: ids, changed: ['records'] });
  });

  it('comes only for a household that is Secured, whatever time stands beside another', async () => {
    const { member, one, other } = await openDue();
    const due = async () =>
      (await dueToTrim(member.database, 7, 500)).map(({ record_id: id }) => id);
    expect(await due()).toEqual([one, other]);
    for (const state of ['saved', 'received', 'held', 'trimmed']) {
      await member.database.write(({ run }) =>
        run('UPDATE record SET state = ? WHERE id = ?', state, one),
      );
      expect(await due()).toEqual([other]);
    }
  });

  it('comes for the oldest first, and for no more than the server looks at', async () => {
    const { member, ids } = await openSecured({ count: 5 });
    // As if each had been secured in another night, and not in the order of the Saves.
    const nights = [4, 1, 3, 2, 5];
    for (const [at, id] of ids.entries()) {
      const night = `2027-03-0${nights[at]}T02:00:00.000000Z`;
      await member.database.write(({ run }) =>
        run('UPDATE record SET trim_at = ? WHERE id = ?', night, id),
      );
    }
    const oldest = [1, 3, 2, 0, 4].map((at) => ids[at]);
    for (const most of [1, 3, 5, 500]) {
      const named = await dueToTrim(member.database, 7, most);
      expect(named.map((receipt) => receipt.record_id)).toEqual(oldest.slice(0, most));
    }
  });

  it('no-marker-no-trim: is nothing without a marker, and after 60 days all are there in full', async () => {
    const opened = await openToCheckIn();
    const { store, member, server } = opened;
    for (let at = 0; at < 3; at += 1) await saveAny(store);
    await opened.send();
    const bytes = await bytesOn(member);
    for (let day = 0; day <= 60; day += 1) {
      const zero = day % 2 === 0 ? { secured: markerFor(server.current, 0) } : {};
      const spoil = (answer: CheckinAnswer) => ({ ...answer, ...zero });
      expect(await checkIn(opened, day * DAY, { spoil })).toEqual({ asked: [], changed: [] });
    }
    expect(new Set(Object.values(await statesOn(member)))).toEqual(new Set(['received']));
    expect(await bytesOn(member)).toEqual(bytes);
  });
});

describe('a file of an app before this one', () => {
  it('keeps every byte of what is due, and still hears the marker', async () => {
    const opened = await openToCheckIn(new PhoneFolder(), { steps: STEPS.slice(0, 6) });
    const { member, store, server } = opened;
    expect(member.structure).toBe(6);
    await saveAny(store);
    await opened.send();
    const bytes = await bytesOn(member);
    await opened.hear({ secured: markerFor(server.current, ALL) }, server.keys);
    expect(Object.values(await statesOn(member))).toEqual(['secured']);
    for (const after of [7 * DAY, LATER, 60 * DAY]) {
      expect(await checkIn(opened, after)).toEqual({ asked: [], changed: [] });
    }
    expect(await bytesOn(member)).toEqual(bytes);
  });
});

describe('a trim that is cut short', () => {
  /** Each household is there in full, or it was trimmed and nothing of its bytes is left. */
  async function wholeOrTrimmed(member: Due['member'], bytes: Awaited<ReturnType<typeof bytesOn>>) {
    const states = await statesOn(member);
    const left = await bytesOn(member);
    expect(left).toEqual(bytes.filter((row) => states[row.record_id] === 'secured'));
    expect(await rowsIn(member, 'trim_permit')).toEqual([]);
    for (const row of (await rowsOf(member)).records) {
      expect(row['trimmed_at'] !== null).toBe(row['state'] === 'trimmed');
    }
    return Object.values(states).filter((state) => state === 'trimmed').length;
  }

  it('leaves each household whole or trimmed, whichever step the app ends at', async () => {
    const { phone, server, member } = await openDue();
    const bytes = await bytesOn(member);
    await member.database.close();
    const seen = new Set<number>();
    const kills = await killedAtEachStep(
      phone,
      async (twin) => ({ ...(await openToCheckIn(twin)), server }),
      (opened) => checkIn(opened, LATER),
      async (twin) => {
        const opened = { ...(await openToCheckIn(twin)), server };
        seen.add(await wholeOrTrimmed(opened.member, bytes));
        await checkIn(opened, LATER + MINUTE);
        await checkIn(opened, LATER + MINUTE);
        expect(await wholeOrTrimmed(opened.member, bytes)).toBe(2);
      },
    );
    expect([...seen].sort()).toEqual([0, 1, 2]);
    expect(kills).toBeGreaterThan(30);
  });

  it.each([
    ['the phone is full', 13],
    ['the storage fails', 10],
  ])('leaves each household whole or trimmed, whichever step %s at', async (_what, code) => {
    const { phone, server, member } = await openDue();
    const bytes = await bytesOn(member);
    await member.database.close();
    const steps: string[] = [];
    const seen = new Set<number>();
    for (let at = 0; at <= steps.length; at += 1) {
      const twin = phone.twin();
      const opened = { ...(await openToCheckIn(twin)), server };
      let step = -1;
      twin.fault = (now) => {
        step += 1;
        if (at === 0) steps.push(now);
        else if (step === at - 1) failing(/./, code)(now);
      };
      await checkIn(opened, LATER).catch(() => undefined);
      twin.fault = () => undefined;
      seen.add(await wholeOrTrimmed(opened.member, bytes));
      // It is due again, and what failed once does not fail for ever.
      await checkIn(opened, LATER + MINUTE);
      await checkIn(opened, LATER + MINUTE);
      expect(await wholeOrTrimmed(opened.member, bytes)).toBe(2);
      await opened.member.database.close();
    }
    expect(steps.length).toBeGreaterThan(30);
    expect([...seen].sort()).toEqual([0, 1, 2]);
  });
});
