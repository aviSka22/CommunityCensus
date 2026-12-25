/** @jest-environment node */
import { createHash } from 'node:crypto';

import type { Phone } from '@/dev/phone';
import { writeStatus } from '@/services/record-store/phone-status';
import {
  ANNA,
  BINA,
  PLACE,
  saveAny,
  saveOne,
  syntheticHouseholds,
} from '@/services/record-store/testing';
import type { AnswerPart, CheckinFile } from '@/services/sync/answer-part';
import { createCheckin } from '@/services/sync/checkin';
import { markersIn } from '@/services/sync/checkin-markers';
import { FACTS, FakeCheckins, newId, NOTHING_NEW } from '@/services/sync/checkin-testing';
import type { ReferenceRun } from '@/services/sync/reference-run';
import { FakeServer } from '@/services/sync/testing';
import { currentName, keptName } from '@/storage/member-files';
import { failing, Killed } from '@/storage/node/phone';
import { StorageError } from '@/storage/ports';

import {
  appOfAnna,
  appWith,
  cut,
  HOUR,
  MINUTE,
  openSendingApp,
  rowsFor,
  type SendingApp,
  type SendingParts,
} from './testing';

const KEY = `dbkey.${ANNA}`;
const [HERS, HER_CREDENTIAL] = [`cca_${ANNA}`, `ccu_${ANNA}`];
const [HIS, HIS_CREDENTIAL] = [`cca_${BINA}`, `ccu_${BINA}`];
const turn = () => new Promise((resolve) => setImmediate(resolve));

/** In the place of the server's instruction after a restore, where a test gives one. */
let mockInstruction: AnswerPart | null = null;
function mockOr(real: AnswerPart): AnswerPart {
  return (...asked) => (mockInstruction ?? real)(...asked);
}
jest.mock('@/services/sync/resend', () => {
  const name = '@/services/sync/resend';
  const real = jest.requireActual<typeof import('@/services/sync/resend')>(name);
  return { ...real, applyResend: mockOr(real.applyResend) };
});

/** The app's own check-in, on a phone that is told by the test what it is. */
const checkinWith =
  (reference: ReferenceRun): NonNullable<SendingParts['checkin']> =>
  (parts) =>
    createCheckin({ ...parts, newId, reference, facts: () => Promise.resolve(FACTS) });
const checkin = checkinWith(NOTHING_NEW);

let census: FakeCheckins;
beforeEach(() => {
  census = new FakeCheckins();
  mockInstruction = null;
});
// Whatever a test is about: no phone would ever get a report through that the server refuses.
afterEach(() => expect(census.refused).toEqual([]));

/** A server that knows its part of a check-in. */
function newServer(): FakeServer {
  const server = new FakeServer();
  server.checkIn = census.answer;
  return server;
}
/** Anna is signed in, and nothing waits. Her first check-in is over. */
async function ofAnna(more: Partial<SendingParts> = {}) {
  const parts = await appOfAnna({ server: newServer(), checkin, ...more });
  parts.server.checkins.length = 0;
  return parts;
}

const end = (app: SendingApp) => expect(() => app.end()).toThrow(Killed);
/** On what each check-in came. */
const asked = ({ checkins }: FakeServer) => checkins.map((one) => one.on);
function last({ checkins }: FakeServer) {
  const { report } = checkins.at(-1) ?? {};
  if (report === undefined) throw new Error('There was no check-in.');
  return report;
}
/** One start in the background, and on what it checked in. */
async function wake(app: SendingApp, server: FakeServer) {
  server.checkins.length = 0;
  await app.triggers.inBackground(new AbortController().signal);
  return asked(server);
}
async function statusOf(phone: Phone, memberId = ANNA) {
  const rows = await rowsFor(phone, 'phone_status', memberId);
  return Object.fromEntries(rows.map(({ key, value }) => [key, value]));
}

/**
 * So many households that the server has, or that it holds, as they stand in the file afterwards.
 * To save and send hundreds of them would take longer than a test has. They are in order of ID.
 */
async function putAnswered(
  file: CheckinFile,
  count: number,
  holdReason: string | null = null,
): Promise<readonly { readonly record_id: string; readonly payload_hash: string }[]> {
  const at = '2027-03-08T05:50:00Z';
  const answer = holdReason === null ? 'received' : 'held';
  const all = Array.from({ length: count }, () => {
    const id = newId();
    return { record_id: id, payload_hash: createHash('sha256').update(id).digest('hex') };
  });
  await file.write(async (to) => {
    for (const [index, { record_id: id, payload_hash: hash }] of all.entries()) {
      await to.run(
        `INSERT INTO record (id, reference, state, latest_rev, received_rev, form_version,
           village_id, first_saved_at, last_saved_at, hold_reason)
         VALUES (?, ?, ?, 1, 1, 1, ?, ?, ?, ?)`,
        ...[id, `SYNTHETIC-${id}`, answer, PLACE.village_id, at, at, holdReason],
      );
      await to.run(
        `INSERT INTO receipt (record_id, rev, payload_hash, ledger_no, ledger_epoch, server_time,
           key_id, signature, answer, stored_at)
         VALUES (?, 1, ?, ?, 1, ?, 'synthetic', 'synthetic', ?, ?)`,
        ...[id, hash, 2001 + index, at, answer, at],
      );
    }
  });
  return all.sort((one, two) => (one.record_id < two.record_id ? -1 : 1));
}

/** Every request from here on, in the order in which they come. */
function requestsTo(server: FakeServer): readonly string[] {
  const seen: string[] = [];
  let count = server.checkins.length;
  server.arriving = () => {
    const isCheckin = server.checkins.length > count;
    count = server.checkins.length;
    const { on = '' } = (isCheckin ? server.checkins : server.requests).at(-1) ?? {};
    seen.push(`${isCheckin ? 'check-in' : 'households'} on ${on}`);
  };
  return seen;
}
/** From here on the households get through, and no check-in does. */
function cutCheckins(server: FakeServer): void {
  let count = server.checkins.length;
  server.arriving = () => {
    if (server.checkins.length <= count) return;
    count = server.checkins.length;
    throw new TypeError();
  };
}

/**
 * Anna has used the phone before Bina, who is signed in now. Each has a household here. The server
 * has answered for both today, unless `isNextDay` says that this was yesterday.
 */
async function shared({ isWaiting = false, isNextDay = false } = {}) {
  const parts = await ofAnna();
  const { server, app } = parts;
  const connect = isWaiting ? cut(server) : () => undefined;
  const annas = await app.save(1);
  await app.signIn(BINA);
  const binas = await app.save(1);
  connect();
  if (isNextDay) parts.clock.set(parts.clock.now().getTime() + 24 * HOUR);
  server.checkins.length = 0;
  return { ...parts, annas, binas };
}

describe('checkin-contents: the report of a member', () => {
  let going: (Awaited<ReturnType<typeof ofAnna>> & { readonly theirs: FakeCheckins }) | undefined;
  // Twenty check-ins in four parts. Each goes on where the one before it has ended.
  it.each([5, 10, 15, 20])(
    'is one row at the server after %i check-ins, and says what the file holds',
    async (times) => {
      going ??= { ...(await ofAnna()), theirs: census };
      const { phone, server, app, theirs } = going;
      while (server.checkins.length < times) {
        await app.save(1);
        await app.triggers.syncNow();
      }
      expect(server.checkins).toHaveLength(times);
      expect(theirs.kept.size).toBe(1);
      const { report } = [...theirs.kept.values()][0] ?? {};
      const receipts = await rowsFor(phone, 'receipt');
      expect(report).toMatchObject({
        ...FACTS,
        ...{ schema_version: 7, byte_format: 1, form_version_in_use: 1, file_no: 1 },
        counts: { ...(await app.records().countByState()), stuck: 0, change_not_sent: 0 },
        highest_receipt: { epoch: 1, ledger_no: receipts.at(-1)?.ledger_no },
        ...{ kept_files: [], events: [], held_listed: [], declined: [], trim_due: [] },
      });
      expect(report?.counts.received).toBe(times);
      expect(report?.highest_receipt?.ledger_no).toBe(1000 + times);
      // Every one of them had a number of its own, under the one ID of these files.
      const numbers = server.checkins.map(({ report: one }) => one.report_counter);
      expect(numbers).toEqual(numbers.map((_, at) => (numbers[0] ?? 0) + at));
      expect(new Set(server.checkins.map(({ report: one }) => one.file_id)).size).toBe(1);
      expect(theirs.refused).toEqual([]);
    },
  );

  it('says of no family who they are, and of those that did not agree only how many', async () => {
    const { server, app } = await ofAnna();
    const households = syntheticHouseholds(3, 17);
    for (const household of households) await saveOne(app.records(), household);
    const { recordId: draftId } = await app.records().createDraft(1, 'meeting');
    await app.records().decline(draftId, PLACE.village_id);
    await app.quiet();
    await app.triggers.syncNow();
    expect(last(server).declined).toEqual([{ village_id: PLACE.village_id, count: 1 }]);
    const told = JSON.stringify(server.checkins.map(({ report }) => report));
    const names = households.flatMap(({ members }) => members.map(({ name_kn }) => name_kn));
    expect(names.length).toBeGreaterThan(3);
    const references = (await app.records().listRecords()).map(({ reference }) => reference);
    const mobiles = households.map(({ mobile }) => mobile);
    for (const secret of [...names, ...mobiles, ...references, ANNA]) {
      expect(told).not.toContain(secret);
    }
  });
});

describe('two members of one phone', () => {
  it('have one request each, after the households of both, and each on their own', async () => {
    const { server, app } = await shared({ isWaiting: true, isNextDay: true });
    const seen = requestsTo(server);
    await app.triggers.syncNow();
    expect(seen).toEqual([
      ...[`households on ${HIS}`, `households on ${HER_CREDENTIAL}`],
      ...[`check-in on ${HIS}`, `check-in on ${HER_CREDENTIAL}`],
    ]);
    const [his, hers] = server.checkins.map(({ report }) => report);
    expect(his?.counts).toMatchObject({ saved: 0, received: 1, held: 0 });
    expect(hers?.counts).toMatchObject({ saved: 0, received: 0, held: 1 });
    expect(his?.file_id).not.toBe(hers?.file_id);
    // The form and the list of who is signed in are not hers, and nothing is asked in her name.
    expect(his).toMatchObject({ form_version_in_use: 1, markers: { places_version: 3 } });
    expect(hers).toMatchObject({ form_version_in_use: null, markers: { places_version: null } });
    expect(hers?.held_listed).toEqual([]);
  });

  it('are asked about where nobody is signed in too, each once a day', async () => {
    const { phone, server, clock, app } = await shared();
    end(app);
    phone.keys.delete('member.current');
    // Both were heard today.
    const next = await openSendingApp({ phone, server, clock, checkin });
    expect(asked(server)).toEqual([]);
    const comesBack = async () => {
      await next.leave();
      await next.pass(6 * MINUTE);
      await next.toFront();
    };
    await next.pass(24 * HOUR);
    for (let times = 0; times < 5; times += 1) await comesBack();
    expect(asked(server)).toEqual([HER_CREDENTIAL, HIS_CREDENTIAL]);
    await next.leave();
    expect(await wake(next, server)).toEqual([]);
    await next.pass(24 * HOUR);
    expect(await wake(next, server)).toEqual([HER_CREDENTIAL, HIS_CREDENTIAL]);
    expect(await wake(next, server)).toEqual([]);
  });

  it('are asked about: he each time that he is back, and she once a day', async () => {
    const { server, app } = await shared();
    const comesBack = async (times: number) => {
      server.checkins.length = 0;
      for (let left = times; left > 0; left -= 1) {
        await app.leave();
        await app.pass(6 * MINUTE);
        await app.toFront();
      }
      return asked(server);
    };
    expect(await comesBack(3)).toEqual([HIS, HIS, HIS]);
    await app.pass(24 * HOUR);
    expect(await comesBack(3)).toEqual([HIS, HER_CREDENTIAL, HIS, HIS]);
    server.checkins.length = 0;
    // Not at Sync now either, which says what has become of his.
    await app.triggers.syncNow();
    expect(asked(server)).toEqual([HIS]);
  });

  it('are each asked about once a day in the background', async () => {
    const { server, app } = await shared();
    await app.triggers.syncNow();
    await app.leave();
    expect(await wake(app, server)).toEqual([]);
    await app.pass(24 * HOUR);
    server.checkIn = (one) =>
      one.memberId === BINA ? [422, 'invalid_request'] : census.answer(one);
    expect(await wake(app, server)).toEqual([HIS, HER_CREDENTIAL]);
    // His is still to come, and hers has been on this day.
    server.checkIn = census.answer;
    expect(await wake(app, server)).toEqual([HIS]);
    expect(await wake(app, server)).toEqual([]);
  });

  it.each<[string, (phone: Phone, server: FakeServer) => void]>([
    [
      'nothing can be written into his file',
      (phone) => {
        phone.disk.fault = failing(new RegExp(`^${currentName(BINA)}: (INSERT|UPDATE)`));
      },
    ],
    [
      'the server refuses his report',
      (_phone, server) => {
        server.checkIn = (one) =>
          one.memberId === BINA ? [422, 'invalid_request'] : census.answer(one);
      },
    ],
    [
      'the answer about him is not whole',
      (_phone, server) => {
        server.checkIn = (one) =>
          one.memberId === BINA ? { ...census.answer(one), statuses: [null] } : census.answer(one);
      },
    ],
  ])('hold each other back in nothing: where %s, hers goes', async (_what, spoil) => {
    const { phone, server, clock, app } = await shared();
    const before = await statusOf(phone);
    await app.pass(24 * HOUR);
    spoil(phone, server);
    await app.triggers.syncNow();
    expect(asked(server).at(-1)).toBe(HER_CREDENTIAL);
    phone.disk.fault = () => undefined;
    const at = `${clock.now().toISOString().slice(0, 19)}Z`;
    expect(before['last_contact_at']).not.toBe(at);
    expect((await statusOf(phone))['last_contact_at']).toBe(at);
  });

  it.each<[string, (server: FakeServer) => void]>([
    ['cannot be reached', (server) => void cut(server)],
    ['is busy', (server) => void (server.checkIn = () => [429, 'too_many_requests', 60])],
    ['is down', (server) => void (server.checkIn = () => [503, 'try_later'])],
    ['is not the one that answers', (server) => void (server.checkIn = () => ({ ok: true }))],
  ])('are not both asked about where the server %s: one request tells it', async (_how, spoil) => {
    const { server, app } = await shared({ isNextDay: true });
    spoil(server);
    await app.triggers.syncNow();
    expect(asked(server)).toEqual([HIS]);
  });

  it('have no file open while the server is asked about them, but his in which he is at work', async () => {
    const { phone, server, app } = await shared({ isNextDay: true });
    const open = new Set<string>();
    phone.disk.fault = (step) => {
      const [name = '', what] = step.split(': ');
      if (step.startsWith('open ')) open.add(step.slice('open '.length));
      else if (what === 'close') open.delete(name);
    };
    const during: string[][] = [];
    server.arriving = () => void during.push([...open]);
    await app.triggers.syncNow();
    expect(asked(server)).toEqual([HIS, HER_CREDENTIAL]);
    expect(during).toEqual([[], []]);
    expect([...open]).toEqual([]);
  });

  it('wait for no answer: she signs in while she is asked about, and has her file at once', async () => {
    const { server, app, annas } = await shared({ isNextDay: true });
    const ended: AbortSignal[] = [];
    server.arriving = (signal) => {
      if (asked(server).at(-1) !== HER_CREDENTIAL || ended.length > 0) return undefined;
      ended.push(signal);
      return new Promise(() => undefined);
    };
    const run = app.triggers.syncNow();
    while (ended.length === 0) await turn();
    await app.signIn(ANNA);
    expect(ended[0]?.aborted).toBe(true);
    expect((await app.records().listRecords()).map(({ id }) => id)).toEqual(annas);
    await run;
    // The server has just answered for him, so there is nothing to ask for his sake.
    expect(asked(server)).toEqual([HIS, HER_CREDENTIAL, HERS]);
  });
});

it('keeps a household that is saved meanwhile only until the answer is here', async () => {
  const { server, app } = await ofAnna();
  const seen = requestsTo(server);
  const arriving = server.arriving;
  let isSaved = false;
  server.arriving = async (signal) => {
    await arriving(signal);
    if (isSaved) return;
    isSaved = true;
    await saveAny(app.records());
  };
  await app.triggers.syncNow();
  expect(seen).toEqual([`check-in on ${HERS}`, `households on ${HERS}`]);
  expect(await app.records().countByState()).toMatchObject({ saved: 0, received: 1 });
});

describe('a check-in that fails', () => {
  it.each<[string, (server: FakeServer, phone: Phone) => void]>([
    ['finds no network', (server) => cutCheckins(server)],
    ['is refused', (server) => void (server.checkIn = () => [500, 'internal'])],
    ['is answered by something else', (server) => void (server.checkIn = () => ({ ok: true }))],
    [
      'has an answer that is not whole',
      (server) =>
        void (server.checkIn = (one) => ({ ...census.answer(one), events_ack: undefined })),
    ],
    [
      'has an answer that the phone cannot write to its end',
      (_server, phone) => {
        let isBegun = false;
        phone.disk.fault = (step) => {
          isBegun ||= step.includes('SET server_status');
          if (isBegun && step.includes('phone_status')) throw new StorageError(10);
        };
      },
    ],
  ])('since it %s moves nothing, and the next moment asks again', async (_how, spoil) => {
    const { phone, server, app, ids } = await appWith(3, { server: newServer(), checkin });
    census.say(ANNA, ids[0] ?? '', 'returned', 'incomplete');
    spoil(server, phone);
    expect(await app.triggers.syncNow()).toMatchObject({ ending: 'all_sent', received: 3 });
    expect(server.stored.size).toBe(3);
    phone.disk.fault = () => undefined;
    const told = async () =>
      (await rowsFor(phone, 'record')).map(({ state, server_status: status }) => [state, status]);
    expect(await told()).toEqual(Array(3).fill(['received', null]));
    expect((await statusOf(phone))['status_marker']).toBe('{"epoch":1,"ledger_no":5000}');

    // No network that is back and no Save brings one, but only the next moment.
    server.checkIn = census.answer;
    server.arriving = () => undefined;
    server.checkins.length = 0;
    await app.findNetwork();
    await app.save(1);
    expect(server.checkins).toEqual([]);
    await app.leave();
    await app.pass(6 * MINUTE);
    await app.toFront();
    expect(asked(server)).toEqual([HERS]);
    expect(await told()).toEqual([
      ['received', 'returned'],
      ...Array<unknown>(3).fill(['received', null]),
    ]);
  });

  it('is not the one of the day', async () => {
    const { server, app } = await ofAnna();
    await app.leave();
    await app.pass(24 * HOUR);
    cutCheckins(server);
    expect(await wake(app, server)).toEqual([HERS]);
    server.arriving = () => undefined;
    expect(await wake(app, server)).toEqual([HERS]);
    expect(await wake(app, server)).toEqual([]);
  });
});

describe('status-list: the later words of the server', () => {
  it('450 of them come in three requests, and none a second time', async () => {
    const { phone, server, app } = await ofAnna();
    const households = await putAnswered(app.records().checkin, 450);
    for (const { record_id: id } of households) census.say(ANNA, id, 'returned', 'incomplete');
    // That of another member is told to no one else.
    census.say(BINA, newId(), 'withdrawn');
    await app.triggers.syncNow();
    const from = server.checkins.map(({ report }) => report.markers.status);
    expect(from).toEqual([
      { epoch: 1, ledger_no: 5000 },
      { epoch: 1, ledger_no: 5200 },
      { epoch: 1, ledger_no: 5400 },
    ]);
    const records = await rowsFor(phone, 'record');
    const isTold = ({ server_status: status }: Record<string, unknown>) => status === 'returned';
    expect(records.filter(isTold)).toHaveLength(450);
    server.checkins.length = 0;
    await app.triggers.syncNow();
    expect(server.checkins.map(({ report }) => report.markers.status)).toEqual([
      { epoch: 1, ledger_no: 5451 },
    ]);
  });

  it('are told to whoever shows the households, and an answer that changes nothing is not', async () => {
    const { app } = await ofAnna();
    const [id = ''] = await app.save(1);
    const heard: string[] = [];
    app.records().subscribe((what) => void heard.push(what));
    await app.triggers.syncNow();
    expect(heard).toEqual([]);
    census.say(ANNA, id, 'returned', 'incomplete');
    await app.triggers.syncNow();
    expect(heard).toEqual(['records']);
  });

  it('come in ten requests at most, and the rest at the next moment', async () => {
    const { phone, server, app } = await ofAnna();
    const households = await putAnswered(app.records().checkin, 12);
    for (const { record_id: id } of households) census.say(ANNA, id, 'returned');
    census.pageSize = 1;
    const told = async () =>
      (await rowsFor(phone, 'record')).filter(({ server_status: status }) => status !== null);
    await app.triggers.syncNow();
    expect(server.checkins).toHaveLength(10);
    expect(await told()).toHaveLength(10);
    await app.triggers.syncNow();
    expect(server.checkins).toHaveLength(12);
    expect(await told()).toHaveLength(12);
  });

  it('are asked for no more where a page brings the phone no further', async () => {
    const { server, app } = await ofAnna();
    census.more = ({ report }) => ({ statuses_more: true, status_marker: report.markers.status });
    await app.triggers.syncNow();
    expect(server.checkins).toHaveLength(1);
  });

  it('are told to no one on the credential, whose file stays as it is', async () => {
    const { phone, server, app, annas } = await shared({ isNextDay: true });
    census.say(ANNA, annas[0] ?? '', 'returned', 'incomplete');
    const before = await rowsFor(phone, 'record');
    await app.triggers.syncNow();
    expect(asked(server)).toEqual([HIS, HER_CREDENTIAL]);
    expect(await rowsFor(phone, 'record')).toEqual(before);
  });
});

describe('held-listing: households that wait for a sign-in', () => {
  /** Of what the credential brought after her session was over, the server holds so many. */
  async function held(count = 20) {
    const parts = await ofAnna();
    const { server, app } = parts;
    server.refused.set(ANNA, [403, 'phone_replaced']);
    // The server holds them for want of a sign-in, whatever has ended the session.
    server.answer = (answer) =>
      answer.answer === 'held' ? { ...answer, reason: 'no_live_sign_in' } : answer;
    await app.save(count);
    expect(await app.records().countByState()).toMatchObject({ held: count });
    await app.triggers.syncNow();
    return parts;
  }
  /** The server lets go at once what the phone names. */
  function letGo(): void {
    census.more = ({ report }) => {
      const words = report.held_listed.map(({ record_id }, at) => ({
        ...{ record_id, status: 'released' as const, ledger_no: 5001 + at },
        reason_code: 'signed_in_again',
      }));
      return { statuses: words, status_marker: { epoch: 1, ledger_no: 5000 + words.length } };
    };
  }

  it('are named at the first check-in after it, by ID and hash, and never without one', async () => {
    const { phone, server, app } = await held();
    expect(asked(server)).toEqual([HER_CREDENTIAL]);
    expect(last(server).held_listed).toEqual([]);

    server.checkins.length = 0;
    server.refused.clear();
    letGo();
    await app.signIn(ANNA);
    expect(asked(server)).toEqual([HERS]);
    const receipts = await rowsFor(phone, 'receipt');
    const named = receipts.map(({ record_id, payload_hash }) => ({ record_id, payload_hash }));
    expect(named).toHaveLength(20);
    expect(last(server).held_listed).toEqual(
      named.sort((one, two) => (String(one.record_id) < String(two.record_id) ? -1 : 1)),
    );
    // The same answer said that they are let go, and once is enough.
    expect(await app.records().countByState()).toMatchObject({ held: 0, received: 20 });
    await app.triggers.syncNow();
    expect(last(server).held_listed).toEqual([]);
  });

  it('are named again where the answer was lost, and 200 in each report', async () => {
    const { server, app } = await ofAnna();
    const all = await putAnswered(app.records().checkin, 230, 'no_live_sign_in');
    // What waits for something else is not named: a sign-in is no reason to let it go.
    await putAnswered(app.records().checkin, 3, 'member_inactive');
    cutCheckins(server);
    await app.signIn(ANNA);
    expect(last(server).held_listed).toHaveLength(200);
    server.arriving = () => undefined;
    const named: unknown[] = [];
    for (let time = 0; time < 4; time += 1) {
      await app.triggers.syncNow();
      named.push(last(server).held_listed);
    }
    expect(named).toEqual([all.slice(0, 200), all.slice(200), [], []]);
  });

  it('stay to be named where the session is over once more before the check-in', async () => {
    const { server, app } = await held(2);
    const connect = cut(server);
    await app.save(1);
    await app.signIn(ANNA);
    connect();
    server.checkins.length = 0;
    // The household that waits is the first to hear of it.
    await app.triggers.syncNow();
    expect(asked(server)).toEqual([HER_CREDENTIAL]);
    expect(last(server).held_listed).toEqual([]);
    server.refused.clear();
    await app.signIn(ANNA);
    expect(asked(server)).toEqual([HER_CREDENTIAL, HERS]);
    expect(last(server).held_listed).toHaveLength(3);
  });

  it('are named to nobody on the credential, where the session ends in the check-in itself', async () => {
    const { phone, server, app } = await held(2);
    server.checkins.length = 0;
    // The server refuses the new session as it did the one before.
    await app.signIn(ANNA);
    expect(server.checkins.map(({ on, report }) => [on, report.held_listed.length])).toEqual([
      [HERS, 2],
      [HER_CREDENTIAL, 0],
    ]);
    expect((await statusOf(phone))['held_to_list']).toBe('0');
  });

  it('are named, and the session is used, also where her file opens only after the sign-in', async () => {
    const { phone, server, clock, app } = await held(2);
    end(app);
    phone.keys.delete('member.current');
    server.refused.clear();
    phone.silent = new RegExp(`^${KEY}`);
    const next = await openSendingApp({ phone, server, clock, checkin });
    await next.signIn(ANNA);
    expect(next.store.records()).toBeNull();
    server.checkins.length = 0;
    phone.silent = null;
    await next.store.check();
    await next.quiet();
    expect(next.engine.status().sessionOver).toBeNull();
    expect(asked(server)).toEqual([HERS]);
    expect(last(server).held_listed).toHaveLength(2);
    // It is said once, and not at every start from then on.
    await next.triggers.syncNow();
    end(next);
    server.checkins.length = 0;
    const later = await openSendingApp({ phone, server, clock, checkin });
    await later.triggers.syncNow();
    expect(last(server).held_listed).toEqual([]);
  });
});

it('a session that ends during it goes on with the credential, and Home hears of it', async () => {
  const { server, app } = await ofAnna();
  server.refused.set(ANNA, [403, 'phone_replaced']);
  await app.triggers.syncNow();
  expect(asked(server)).toEqual([HERS, HER_CREDENTIAL]);
  expect(app.engine.status().sessionOver).toBe('phone_replaced');
  // It is the same report: the first was never taken.
  const [first, second] = server.checkins.map(({ report }) => report);
  expect(second).toEqual(first);
  await app.triggers.syncNow();
  expect(asked(server)).toEqual([HERS, HER_CREDENTIAL, HER_CREDENTIAL]);
});

describe('kept-file-report: a file that was set aside', () => {
  /** Seven households wait in a file that did not open again, and none in the one after it. */
  async function withKept(how = checkin) {
    const { phone, server, clock, app } = await ofAnna({ checkin: how });
    const { recordId: draftId } = await app.records().createDraft(1, 'meeting');
    await app.records().decline(draftId, PLACE.village_id);
    await app.triggers.syncNow();
    const connect = cut(server);
    const kept = await app.save(7);
    end(app);
    const key = phone.keys.get(KEY) ?? '';
    phone.keys.delete(KEY);
    const next = await openSendingApp({ phone, server, clock, checkin: how });
    await next.store.carryOn();
    await next.quiet();
    connect();
    server.checkins.length = 0;
    return { phone, server, clock, app: next, key, kept };
  }

  it('goes with the report of the one in use, and adds no request', async () => {
    const { server, app } = await withKept();
    for (let time = 0; time < 20; time += 1) await app.triggers.syncNow();
    expect(server.checkins).toHaveLength(20);
    const { file_id: fileId } = last(server);
    expect([...census.kept.keys()].sort()).toEqual([`${fileId} 1`, `${fileId} 2`]);
    const ofKept = census.kept.get(`${fileId} 1`);
    expect(ofKept?.counts.saved).toBe(7);
    // What its last own report said stays there, as the families that did not agree.
    expect(ofKept?.report?.declined).toEqual([{ village_id: PLACE.village_id, count: 1 }]);
    expect(last(server).declined).toEqual([]);
    expect([...census.events.values()]).toMatchObject([
      { kind: 'store_event', detail: { reason: 'key_absent', file_no: 1 } },
    ]);
    const told = server.checkins.map(({ report }) => report.events.length);
    expect(told).toEqual([1, ...Array<number>(19).fill(0)]);
  });

  it('sends what is in it once it opens again, and hears of it with the one request', async () => {
    const { phone, server, clock, app, key, kept } = await withKept();
    await app.triggers.syncNow();
    end(app);
    phone.keys.set(KEY, key);
    server.checkins.length = 0;
    const next = await openSendingApp({ phone, server, clock, checkin });
    expect(server.stored.size).toBe(7);
    expect(last(server).kept_files).toEqual([{ file_no: 1, unsent: 0 }]);
    expect(census.kept.get(`${last(server).file_id} 1`)?.counts.saved).toBe(0);
    expect(census.events.size).toBe(1);

    server.checkins.length = 0;
    census.say(ANNA, kept[3] ?? '', 'returned', 'incomplete');
    await next.triggers.syncNow();
    expect(server.checkins).toHaveLength(1);
    const file = await phone.disk.twin().parts().storage.open(keptName(ANNA, 1));
    await file.run(`PRAGMA key = "x'${key}'"`);
    const returned = await file.all(
      "SELECT id, server_status_reason AS reason FROM record WHERE server_status = 'returned'",
    );
    await file.close();
    expect(returned).toEqual([{ id: kept[3], reason: 'incomplete' }]);
  });

  it('holds back no word on the households of the one in use where it takes nothing in', async () => {
    const { phone, server, clock, app, key, kept } = await withKept();
    end(app);
    phone.keys.set(KEY, key);
    const next = await openSendingApp({ phone, server, clock, checkin });
    const [id = ''] = await next.save(1);
    server.checkins.length = 0;
    for (const recordId of [...kept.slice(0, 3), id]) census.say(ANNA, recordId, 'returned');
    census.pageSize = 1;
    phone.disk.fault = failing(new RegExp(`^${keptName(ANNA, 1)}: (INSERT|UPDATE)`));
    await next.triggers.syncNow();
    phone.disk.fault = () => undefined;
    expect(server.checkins).toHaveLength(4);
    expect(await rowsFor(phone, 'record')).toMatchObject([{ id, server_status: 'returned' }]);
  });

  it('takes no part of an answer for which it was not asked, and loses no word by that', async () => {
    const { phone, server, clock, app, key, kept } = await withKept();
    end(app);
    phone.keys.set(KEY, key);
    const next = await openSendingApp({ phone, server, clock, checkin });
    expect(server.stored.size).toBe(7);
    census.say(ANNA, kept[0] ?? '', 'returned', 'incomplete');
    // Its key does not answer, so only the other file hears of that word.
    const silent = () => void (phone.silent = new RegExp(`^${KEY}$`));
    silent();
    await next.triggers.syncNow();
    // Now it answers again, but only when the report has gone without this file.
    silent();
    server.arriving = () => void (phone.silent = null);
    await next.triggers.syncNow();
    server.arriving = () => undefined;
    await next.triggers.syncNow();
    const file = await phone.disk.twin().parts().storage.open(keptName(ANNA, 1));
    await file.run(`PRAGMA key = "x'${key}'"`);
    const returned = await file.all("SELECT id FROM record WHERE server_status = 'returned'");
    await file.close();
    expect(returned).toEqual([{ id: kept[0] }]);
  });

  it('hears later of a restore, and the form is asked for anew only for the one in use', async () => {
    const heard: string[] = [];
    const how = checkinWith({
      ...NOTHING_NEW,
      beginAgain: () => void heard.push('from the beginning'),
      fetchNew: () => Promise.resolve(void heard.push('what is new')),
    });
    const { phone, server, clock, app, key } = await withKept(how);
    await app.records().checkin.write((to) => to.run('UPDATE form_state SET marker = 7'));
    census.head = { ...census.head, epoch: 2 };
    mockInstruction = async (to) => {
      if ((await markersIn(to)).epoch < 2) await writeStatus(to, 'ledger_epoch', '2');
    };
    heard.length = 0;
    await app.triggers.syncNow();
    expect(heard.splice(0)).toEqual(['from the beginning', 'what is new']);
    expect(await rowsFor(phone, 'form_state')).toMatchObject([{ marker: 0 }]);
    await app.triggers.syncNow();
    expect(heard.splice(0)).toEqual(['what is new']);
    end(app);
    phone.keys.set(KEY, key);
    await openSendingApp({ phone, server, clock, checkin: how });
    expect(last(server).kept_files).toEqual([{ file_no: 1, unsent: 0 }]);
    expect(heard).toEqual(['what is new']);
  });

  it('is followed by one under the same ID, whose reports count on', async () => {
    const { phone, server, clock, app } = await ofAnna();
    for (let time = 0; time < 5; time += 1) await app.triggers.syncNow();
    const before = last(server);
    expect(before.file_no).toBe(1);
    end(app);
    phone.keys.delete(KEY);
    const next = await openSendingApp({ phone, server, clock, checkin });
    await next.store.carryOn();
    await next.quiet();
    expect(last(server)).toMatchObject({ file_id: before.file_id, file_no: 2 });
    expect(last(server).report_counter).toBeGreaterThan(before.report_counter);
    expect(census.kept.get(`${before.file_id} 2`)?.counts.saved).toBe(0);
  });

  it('is told of once, also when the one after it is set aside in its turn', async () => {
    const { phone, server, clock, app } = await withKept();
    await app.triggers.syncNow();
    expect(last(server).events).toHaveLength(1);
    end(app);
    for (const name of phone.keys.keys()) if (name.startsWith(KEY)) phone.keys.delete(name);
    server.checkins.length = 0;
    const next = await openSendingApp({ phone, server, clock, checkin });
    await next.store.carryOn();
    await next.quiet();
    await next.triggers.syncNow();
    const told = server.checkins.flatMap(({ report }) => report.events);
    expect(told).toMatchObject([
      { kind: 'store_event', detail: { reason: 'key_absent', file_no: 2 } },
    ]);
    expect(last(server)).toMatchObject({ file_no: 3 });
    expect(last(server).kept_files.map(({ file_no: fileNo }) => fileNo)).toEqual([1, 2]);
  });
});

describe('households that the server has lost', () => {
  /** It was put back to a day on which it had none of them, and says so at the next check-in. */
  function lose(server: FakeServer, ids: readonly string[]): void {
    mockInstruction = async (to, { changed }) => {
      if ((await markersIn(to)).epoch > 1) return;
      server.stored.clear();
      server.epoch = 2;
      await writeStatus(to, 'ledger_epoch', '2');
      const here = await to.all<{ id: string }>('SELECT id FROM record');
      const lost = here.filter(({ id }) => ids.includes(id));
      for (const { id } of lost) {
        await to.run("UPDATE record SET state = 'saved', received_rev = NULL WHERE id = ?", id);
      }
      if (lost.length > 0) changed('saved');
    };
  }
  const statesIn = async (app: SendingApp) =>
    (await app.records().listRecords()).map(({ state }) => state);

  it('go again in the run that has heard of it, after that check-in', async () => {
    const { server, app } = await ofAnna();
    const ids = await app.save(3);
    server.requests.length = 0;
    const told: string[] = [];
    app.records().subscribe((what) => void told.push(what));
    lose(server, ids.slice(0, 2));
    await app.triggers.syncNow();
    expect(told.slice(0, 2)).toEqual(['records', 'saved']);
    expect(server.requests).toHaveLength(1);
    expect([...server.stored.keys()]).toEqual(ids.slice(0, 2));
    expect(await statesIn(app)).toEqual(Array(3).fill('received'));
    expect(app.engine.status()).toMatchObject({ waiting: 0, nextRunAt: null });
  });

  it('of another member go again in that run too, on the credential of that member', async () => {
    const { server, app } = await ofAnna();
    const ids = await app.save(2);
    await app.signIn(BINA);
    server.requests.length = 0;
    lose(server, ids);
    await app.triggers.syncNow();
    expect(server.requests.map(({ on }) => on)).toEqual([HER_CREDENTIAL]);
    expect([...server.stored.keys()]).toEqual(ids);
    expect(app.engine.status()).toMatchObject({ waiting: 0, nextRunAt: null });
  });

  it('that this very run has sent wait for the next one, and it is planned', async () => {
    const { server, app, ids } = await appWith(3, { server: newServer(), checkin });
    lose(server, ids);
    await app.triggers.syncNow();
    // Each is tried once in a run (PA-51).
    expect(server.requests).toHaveLength(1);
    expect(app.engine.status()).toMatchObject({ waiting: 3 });
    expect(app.engine.status().nextRunAt).not.toBeNull();
    await app.pass(MINUTE);
    expect(server.requests).toHaveLength(2);
    expect(await statesIn(app)).toEqual(Array(3).fill('received'));
    expect(app.engine.status()).toMatchObject({ waiting: 0, nextRunAt: null });
  });
});
