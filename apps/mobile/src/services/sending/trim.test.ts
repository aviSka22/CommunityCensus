/** @jest-environment node */
import { createHash } from 'node:crypto';

import type { Phone } from '@/dev/phone';
import { ANNA, BINA } from '@/services/record-store/testing';
import type { ResendInstruction, SecuredMarker } from '@/services/record-store/types';
import type { CheckinFile } from '@/services/sync/answer-part';
import { createCheckin } from '@/services/sync/checkin';
import { FACTS, FakeCheckins, newId, NOTHING_NEW } from '@/services/sync/checkin-testing';
import { FakeServer } from '@/services/sync/testing';
import { ALL, DAY, heldFor, markerFor, restored, serverTime } from '@/services/sync/trim-testing';
import { keptName } from '@/storage/member-files';
import { Killed } from '@/storage/node/phone';

import {
  appOfAnna,
  cut,
  on,
  openSendingApp,
  rowsFor,
  type SendingApp,
  type SendingParts,
} from './testing';

const KEY = `dbkey.${ANNA}`;
const [HERS, HIS] = [`cca_${ANNA}`, `cca_${BINA}`];
const [HER_CREDENTIAL, HIS_CREDENTIAL] = [`ccu_${ANNA}`, `ccu_${BINA}`];
const checkin: NonNullable<SendingParts['checkin']> = (parts) =>
  createCheckin({
    ...{ ...parts, newId, reference: NOTHING_NEW, facts: () => Promise.resolve(FACTS) },
  });

/** A server that signs what is in its copy, what a restore took, and what it has of the due ones. */
function signingServer() {
  const server = new FakeServer();
  const census = new FakeCheckins();
  server.checkIn = census.answer;
  const said: { marker: SecuredMarker | null; instructions: ResendInstruction[] } = {
    ...{ marker: null, instructions: [] },
  };
  census.more = ({ report }) => {
    const has = report.trim_due.filter(
      ({ record_id: id, payload_hash: hash }) =>
        server.stored.get(id)?.receipt.payload_hash === hash,
    );
    return {
      ...{ ledger_epoch: server.epoch, secured: said.marker },
      resend: said.instructions.filter((one) => one.ledger_epoch > report.markers.ledger_epoch),
      ...(report.trim_due.length > 0 && { held: heldFor(server.current, census.time, has) }),
    };
  };
  return { server, census, said };
}
type Signing = ReturnType<typeof signingServer>;

/** The nightly copy is read back, and holds all that the server has. */
const copied = ({ server, said }: Signing) =>
  void (said.marker = markerFor(server.current, ALL, { ledger_epoch: server.epoch }));
function lostAll({ server, census, said }: Signing): void {
  said.marker = null;
  said.instructions.push(restored(server, 1000));
  census.head = { epoch: server.epoch, ledger_no: 1000 };
}
const statesOf = async (phone: Phone, memberId = ANNA) =>
  (await rowsFor(phone, 'record', memberId)).map(({ state }) => state);
/** What each check-in asked about, from the last one back. */
const due = ({ server }: Signing) => server.checkins.map(({ report }) => report.trim_due.length);

it('secure-and-trim: households go in the check-in that says they are held, a week after the copy', async () => {
  const signing = signingServer();
  const { phone, app } = await appOfAnna({ server: signing.server, checkin });
  await app.save(3);
  copied(signing);
  await app.triggers.syncNow();
  expect(await statesOf(phone)).toEqual(Array(3).fill('secured'));

  signing.server.checkins.length = 0;
  signing.census.time = serverTime(7 * DAY - 1);
  await app.triggers.syncNow();
  await app.triggers.syncNow();
  signing.census.time = serverTime(7 * DAY);
  // The phone hears now that the time has come. Until it has asked, all is there in full.
  await app.triggers.syncNow();
  expect(due(signing)).toEqual([0, 0, 0]);
  expect(await rowsFor(phone, 'revision')).toHaveLength(3);
  const before = await app.records().listRecords();
  await app.triggers.syncNow();
  expect(due(signing)).toEqual([0, 0, 0, 3]);
  expect(await statesOf(phone)).toEqual(Array(3).fill('trimmed'));
  expect(await rowsFor(phone, 'revision')).toEqual([]);
  // The summary still says whose household it was, and where.
  expect(await app.records().listRecords()).toEqual(
    before.map((one) => ({ ...one, state: 'trimmed' })),
  );

  await app.triggers.syncNow();
  const { report } = signing.server.checkins.at(-1) ?? {};
  expect(report).toMatchObject({ trim_due: [], counts: { secured: 0, trimmed: 3 } });
});

it('restore-shared-phone: hers go again on her credential, though she never signs in any more', async () => {
  const signing = signingServer();
  const { server } = signing;
  const { phone, app } = await appOfAnna({ server, checkin });
  const annas = await app.save(2);
  await app.signIn(BINA);
  const binas = await app.save(1);
  const before = await rowsFor(phone, 'revision', ANNA);
  copied(signing);
  /** She is asked about once a day, and he each time (PA-68). */
  const syncNextDay = async () => {
    await app.pass(DAY);
    await app.triggers.syncNow();
  };
  await syncNextDay();
  expect(await statesOf(phone, ANNA)).toEqual(['secured', 'secured']);

  // It is still the same day. His check-in hears of the restore, and hers does not wait for the next.
  lostAll(signing);
  server.requests.length = 0;
  await app.triggers.syncNow();
  // Both have heard of it, and one run brought all of them back.
  expect(on(server)).toEqual([HIS, HER_CREDENTIAL]);
  expect([...server.stored.keys()].sort()).toEqual([...annas, ...binas].sort());
  for (const { record_id: id, bytes } of before) {
    expect(server.stored.get(String(id))?.bytes).toEqual(Buffer.from(bytes as Uint8Array));
  }
  // The server holds them now until she signs in. They are safe all the same, and hers go in time.
  expect(await statesOf(phone, ANNA)).toEqual(['held', 'held']);
  copied(signing);
  await syncNextDay();
  signing.census.time = serverTime(7 * DAY);
  await syncNextDay();
  await syncNextDay();
  expect(await statesOf(phone, ANNA)).toEqual(['trimmed', 'trimmed']);
  expect(await statesOf(phone, BINA)).toEqual(['trimmed']);
  expect(server.checkins.at(-1)?.on).toBe(HER_CREDENTIAL);
});

describe('two members on whose phone nobody is signed in', () => {
  /**
   * The server has answered for both today, but for him only where `isHisLeft` is not set. Hers comes
   * first. `isWaiting`: she was there once more, and one household of hers has not gone yet.
   */
  async function openForNobody(signing: Signing, { isHisLeft = false, isWaiting = false } = {}) {
    const { server, census } = signing;
    const { phone, clock, app } = await appOfAnna({ server, checkin });
    await app.save(1);
    await app.signIn(BINA);
    await app.save(1);
    if (isWaiting) {
      await app.signIn(ANNA);
      const connect = cut(server);
      await app.save(1);
      expect(() => app.end()).toThrow(Killed);
      connect();
    } else expect(() => app.end()).toThrow(Killed);
    phone.keys.delete('member.current');
    if (isHisLeft) {
      clock.set(clock.now().getTime() + DAY);
      server.checkIn = (one) =>
        one.memberId === BINA ? [422, 'invalid_request'] : census.answer(one);
      const first = await openSendingApp({ phone, server, clock, checkin });
      expect(server.checkins.at(-1)?.on).toBe(HIS_CREDENTIAL);
      expect(() => first.end()).toThrow(Killed);
      server.checkIn = census.answer;
    }
    server.checkins.length = server.requests.length = 0;
    const open = () => openSendingApp({ phone, server, clock, checkin });
    return { phone, open };
  }
  const askedOn = ({ server }: Signing) => server.checkins.map((one) => one.on);

  it('follow a restore at once that the check-in of either has heard of', async () => {
    const signing = signingServer();
    const { phone, open } = await openForNobody(signing, { isHisLeft: true });
    lostAll(signing);
    await open();
    // Hers was passed over at first, and then his had heard that the ledger is a newer one.
    expect(askedOn(signing).slice(0, 2)).toEqual([HIS_CREDENTIAL, HER_CREDENTIAL]);
    expect(on(signing.server).sort()).toEqual([HER_CREDENTIAL, HIS_CREDENTIAL]);
    expect(signing.server.stored.size).toBe(2);
    expect(await statesOf(phone, ANNA)).toEqual(['held']);
  });

  it('are asked about again on the same day where one file is behind the other', async () => {
    const signing = signingServer();
    const { server, census } = signing;
    const { phone, open } = await openForNobody(signing, { isHisLeft: true });
    lostAll(signing);
    // The one about her fails, after his has heard of the restore.
    server.checkIn = (one) =>
      one.memberId === ANNA ? [422, 'invalid_request'] : census.answer(one);
    const app = await open();
    expect(() => app.end()).toThrow(Killed);
    expect(await statesOf(phone, ANNA)).toEqual(['received']);
    server.checkIn = census.answer;
    server.checkins.length = 0;
    await open();
    expect(new Set(askedOn(signing))).toEqual(new Set([HER_CREDENTIAL]));
    expect(await statesOf(phone, ANNA)).toEqual(['held']);
    expect(server.stored.size).toBe(2);
  });

  it('are both asked about once more on a day on which a receipt tells of a newer ledger', async () => {
    const signing = signingServer();
    const { phone, open } = await openForNobody(signing, { isWaiting: true });
    lostAll(signing);
    await open();
    expect(askedOn(signing).sort()).toEqual([HER_CREDENTIAL, HIS_CREDENTIAL]);
    // The one that waited, and the two that the server had lost.
    expect(signing.server.stored.size).toBe(3);
    expect(await statesOf(phone, ANNA)).toEqual(['held', 'held']);
  });

  it('are asked about by nobody where neither file is behind the other, and both were heard', async () => {
    const signing = signingServer();
    const { open } = await openForNobody(signing);
    await open();
    expect(askedOn(signing)).toEqual([]);
  });
});

it('restore-after-sign-out: they go again by the daily check-in of a phone that nobody opens any more', async () => {
  const signing = signingServer();
  const { server } = signing;
  const { phone, clock, app } = await appOfAnna({ server, checkin });
  const ids = await app.save(3);
  copied(signing);
  await app.triggers.syncNow();
  expect(await statesOf(phone)).toEqual(['secured', 'secured', 'secured']);
  const before = await rowsFor(phone, 'revision');

  // She signs out for good. Only the phone itself starts the app from here on, in the background.
  expect(() => app.end()).toThrow(Killed);
  for (const entry of ['member.current', `session.${ANNA}`]) {
    expect(phone.keys.delete(entry)).toBe(true);
  }
  phone.isSeen = false;
  const alone = await openSendingApp({ phone, server, clock, checkin });
  const wakeNextDay = async () => {
    server.checkins.length = server.requests.length = 0;
    await alone.pass(DAY);
    await alone.triggers.inBackground(new AbortController().signal);
    expect(alone.auth.state().memberId).toBeNull();
    expect(server.checkins.map((one) => one.on)).toEqual([HER_CREDENTIAL]);
    return on(server);
  };
  expect(await wakeNextDay()).toEqual([]);

  lostAll(signing);
  expect(server.stored.size).toBe(0);
  expect(await wakeNextDay()).toEqual([HER_CREDENTIAL]);
  expect([...server.stored.keys()].sort()).toEqual([...ids].sort());
  for (const { record_id: id, bytes } of before) {
    expect(server.stored.get(String(id))?.bytes).toEqual(Buffer.from(bytes as Uint8Array));
  }
  // The server holds them, for nobody is signed in. It has them, and nothing here waits any more.
  expect(await statesOf(phone)).toEqual(['held', 'held', 'held']);
  expect(await rowsFor(phone, 'revision')).toEqual(before);
  expect(await wakeNextDay()).toEqual([]);
});

it('one marker and one list are for both files of a member, the one that was set aside too', async () => {
  const signing = signingServer();
  const { server, census } = signing;
  const { phone, clock, app } = await appOfAnna({ server, checkin });
  const connect = cut(server);
  await app.save(7);
  expect(() => app.end()).toThrow(Killed);
  const key = phone.keys.get(KEY) ?? '';
  phone.keys.delete(KEY);
  const second = await openSendingApp({ phone, server, clock, checkin });
  await second.store.carryOn();
  await second.quiet();
  connect();
  await second.save(2);
  expect(server.stored.size).toBe(2);
  expect(() => second.end()).toThrow(Killed);

  // Its key is there again, and what is in it goes too.
  phone.keys.set(KEY, key);
  const third = await openSendingApp({ phone, server, clock, checkin });
  expect(server.stored.size).toBe(9);
  copied(signing);
  await third.triggers.syncNow();
  census.time = serverTime(7 * DAY);
  await third.triggers.syncNow();
  server.checkins.length = 0;
  await third.triggers.syncNow();
  expect(due(signing)).toEqual([9]);
  expect(server.checkins.map((one) => one.on)).toEqual([HERS]);

  const file = await phone.disk.twin().parts().storage.open(keptName(ANNA, 1));
  await file.run(`PRAGMA key = "x'${key}'"`);
  const kept = await file.all('SELECT state FROM record');
  expect(await file.all('SELECT * FROM revision')).toEqual([]);
  await file.close();
  expect(kept).toEqual(Array(7).fill({ state: 'trimmed' }));
  expect(await statesOf(phone)).toEqual(['trimmed', 'trimmed']);
});

it('held-before-trim: what the server has lost and nobody knew goes again, in the same run', async () => {
  const signing = signingServer();
  const { server, census } = signing;
  const { phone, app } = await appOfAnna({ server, checkin });
  const [first = '', ...others] = await app.save(3);
  copied(signing);
  await app.triggers.syncNow();
  census.time = serverTime(7 * DAY);
  await app.triggers.syncNow();
  server.stored.delete(first);
  server.requests.length = 0;
  await app.triggers.syncNow();
  expect(await statesOf(phone)).toEqual(['received', 'trimmed', 'trimmed']);
  expect(server.requests.map(({ items }) => items.map(({ record_id: id }) => id))).toEqual([
    [first],
  ]);
  expect([...server.stored.keys()].sort()).toEqual([first, ...others].sort());
});

/**
 * So many households that the server has, and that were secured with its first answer. To save, send
 * and secure thousands of them would take longer than a test has.
 */
async function putSecured({ write }: CheckinFile, server: FakeServer, count: number) {
  const key = { key_id: server.current.id, signature: 'synthetic' };
  await write(async ({ run }) => {
    for (let number = 1; number <= count; number += 1) {
      const id = newId();
      const bytes = Buffer.from(JSON.stringify({ record_id: id }));
      const hash = createHash('sha256').update(bytes).digest('hex');
      const place = { ledger_no: 1000 + number, ledger_epoch: 1, server_time: serverTime(0) };
      const receipt = { record_id: id, rev: 1, payload_hash: hash, ...place, ...key };
      await run(
        `INSERT INTO record (id, reference, state, latest_rev, received_rev, form_version,
           village_id, first_saved_at, last_saved_at, trim_at)
         VALUES (?, ?, 'secured', 1, 1, 1, 'v', 't', 't', ?)`,
        ...[id, `SYNTHETIC-${number}`, serverTime(7 * DAY)],
      );
      await run(
        `INSERT INTO revision (record_id, rev, bytes, hash, form_version, saved_at)
         VALUES (?, 1, ?, ?, 1, 't')`,
        ...[id, bytes, hash],
      );
      await run(
        `INSERT INTO receipt (record_id, rev, payload_hash, ledger_no, ledger_epoch, server_time,
           key_id, signature, answer, stored_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'received', 't')`,
        ...Object.values(receipt),
      );
      server.stored.set(id, { bytes, rev: 1, holdReason: undefined, receipt });
    }
  });
}

describe('trim-cap: five thousand households whose time has come', () => {
  let signing: Signing;
  let phone: Phone;
  let app: SendingApp;
  beforeAll(async () => {
    signing = signingServer();
    ({ phone, app } = await appOfAnna({ server: signing.server, checkin }));
    await putSecured(app.records().checkin, signing.server, 5000);
    // The phone hears now that their time has come, and has asked for none of them yet.
    signing.census.time = serverTime(7 * DAY);
    await app.triggers.syncNow();
    signing.server.checkins.length = 0;
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])(
    'answer %i holds five hundred, and they go',
    async (answer) => {
      await app.triggers.syncNow();
      expect(due(signing)).toEqual(Array(answer).fill(500));
      expect(await app.records().countByState()).toMatchObject({
        ...{ saved: 0, secured: 5000 - answer * 500, trimmed: answer * 500 },
      });
    },
  );

  it('then each has been named once, and nothing of any of them is left', async () => {
    await app.triggers.syncNow();
    const named = signing.server.checkins.flatMap(({ report }) => report.trim_due);
    expect(due(signing).at(-1)).toBe(0);
    expect(new Set(named.map(({ record_id: id }) => id)).size).toBe(5000);
    expect(await rowsFor(phone, 'revision')).toEqual([]);
    expect(signing.census.refused).toEqual([]);
  });
});
