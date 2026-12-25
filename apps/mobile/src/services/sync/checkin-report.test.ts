/** @jest-environment node */
import { writeStatus } from '@/services/record-store/phone-status';
import { rowsOf, saveAny } from '@/services/record-store/testing';
import { STEPS } from '@/storage/migrations/steps';
import type { MemberHere } from '@/storage/device-index';

import { MOST, readFile, reportOf, type FileSays, type ReadingFile } from './checkin-report';
import { FACTS, FakeCheckins, newId, openToCheckIn, said } from './checkin-testing';
import type { PhoneEvent } from './events-out';

type App = Awaited<ReturnType<typeof openToCheckIn>>;

const FILE: MemberHere['files'][number] = {
  ...{ fileNo: 1, structure: 7, waiting: 0, saidCorrupt: false, kept: null },
};
const HERE: MemberHere = { files: [FILE], refReservedTo: null, restartAsked: false };
const REPORT = { fileId: newId(), counter: 1 };

const read = ({ file }: App, more: Partial<ReadingFile> = {}) =>
  readFile(file, {
    ...{ fileNo: 1, newId, before: [], known: undefined, beside: [], heldAfter: null },
    ...more,
  });
const reportFrom = (first: FileSays, ...rest: FileSays[]) =>
  reportOf({
    ...{ says: [first, ...rest], here: HERE, report: first.report ?? REPORT, facts: FACTS },
    ...{ phoneTime: '2027-03-08T06:12:50Z', formInUse: 1, placesVersion: null },
  });
/** The server takes it, or says what is too much in it. */
function refusedFor(report: ReturnType<typeof reportFrom>): readonly string[] {
  const server = new FakeCheckins();
  server.answer({ memberId: 'anna', isOnSession: true, report });
  return server.refused;
}
const set = ({ file }: App, statement: string, ...values: (string | number)[]) =>
  file.write((to) => to.run(statement, ...values));

describe('what a file says of itself', () => {
  it('is how many households stand in each state, and how many have each mark', async () => {
    const app = await openToCheckIn();
    for (let time = 0; time < 9; time += 1) await saveAny(app.store);
    await app.send();
    await saveAny(app.store);
    const { records } = await rowsOf(app.member);
    const states = ['received', 'received', 'held', 'held', 'held', 'secured', 'trimmed'];
    for (const [at, state] of states.entries()) {
      await set(app, 'UPDATE record SET state = ? WHERE id = ?', state, String(records[at]?.id));
    }
    await set(app, "UPDATE record SET stuck = 1, change_not_sent = 1 WHERE state = 'secured'");
    expect((await read(app)).counts).toEqual({
      ...{ saved: 1, received: 4, held: 3, secured: 1, trimmed: 1, stuck: 1, change_not_sent: 1 },
    });
  });

  it('names as its newest receipt the last one of the latest epoch', async () => {
    const app = await openToCheckIn();
    expect((await read(app)).highestReceipt).toBeNull();
    for (let time = 0; time < 3; time += 1) await saveAny(app.store);
    await app.send();
    expect((await read(app)).highestReceipt).toEqual({ epoch: 1, ledger_no: 1003 });
    // After a restore the numbers begin below the last ones of the epoch before.
    const { receipts } = await rowsOf(app.member);
    const [one] = receipts;
    const again = { ...one, ledger_epoch: 2, ledger_no: 700 };
    await set(
      app,
      `INSERT INTO receipt (${Object.keys(again).join(', ')}) VALUES (${Object.keys(again).map(() => '?')})`,
      ...(Object.values(again) as (string | number)[]),
    );
    expect((await read(app)).highestReceipt).toEqual({ epoch: 2, ledger_no: 700 });
  });

  it('counts each report once, and goes on from what stands beside the files', async () => {
    const app = await openToCheckIn();
    const first = (await read(app)).report;
    expect(first?.counter).toBe(1);
    expect((await read(app)).report).toEqual({ fileId: first?.fileId, counter: 2 });
    // What stands beside the files is of another file of hers, which was set aside since.
    const known = { fileId: newId(), counter: 40 };
    expect((await read(app, { known })).report).toEqual({ ...known, counter: 41 });
    // And the file goes on by itself where nothing stands beside it any more.
    expect((await read(app)).report).toEqual({ ...known, counter: 42 });
    expect((await read(app, { known })).report).toEqual({ ...known, counter: 43 });
  });
});

it.each(STEPS.map((_, at) => at + 1))(
  'a file of structure %i, which is only lent, says what it knows',
  async (structure) => {
    const app = await openToCheckIn(undefined, { steps: STEPS.slice(0, structure) });
    await app.file.write((to) => writeStatus(to, 'failed_receipts', '2'));
    if (structure > 3) {
      await saveAny(app.store);
      await app.send();
    }
    const event: PhoneEvent = {
      ...{ event_id: newId(), kind: 'store_event' },
      detail: { reason: 'file_unreadable', file_no: 1 },
    };
    const says = await read(app, { fileNo: 2, beside: [event] });
    expect(says).toMatchObject({ structure, counts: { received: structure > 3 ? 1 : 0 } });
    // The phone tells of the file that it has set aside. What the old one has counted stays there.
    expect(says.events).toHaveLength(structure < 7 ? 1 : 2);
    expect(says.events).toContainEqual(event);
    expect(refusedFor(reportFrom(says))).toEqual([]);
  },
);

describe('the lists of one report', () => {
  const lost = (count: number): PhoneEvent[] =>
    Array.from({ length: count }, (_, at) => ({
      ...{ event_id: newId(), kind: 'store_event' },
      detail: { reason: 'key_absent', file_no: at + 1 },
    }));

  it('have room for so many of each, in all files of the member together', async () => {
    const [current, kept] = [await openToCheckIn(), await openToCheckIn()];
    for (const { file } of [current, kept]) {
      for (const { event_id: id, detail } of lost(30)) {
        await file.write((to) =>
          to.run(
            `INSERT INTO phone_event_out (event_id, kind, detail, made_at)
             VALUES (?, 'store_event', ?, '2027-03-08T06:00:00Z')`,
            id,
            JSON.stringify(detail),
          ),
        );
      }
    }
    const first = await read(current);
    const second = await read(kept, { fileNo: 2, before: [first] });
    expect([first.events.length, second.events.length]).toEqual([30, 20]);
    const report = reportFrom(first, second);
    expect(report.events).toEqual([...first.events, ...second.events]);
    expect(refusedFor(report)).toEqual([]);
  });

  it('tell once of a file that was set aside, however many files are open', async () => {
    const [current, kept] = [await openToCheckIn(), await openToCheckIn()];
    const beside = lost(1);
    const first = await read(current, { beside });
    const second = await read(kept, { fileNo: 2, before: [first], beside });
    expect(reportFrom(first, second).events).toEqual(beside);
  });

  it('name each household that waits for a sign-in, whatever else was said of it, and none that goes again', async () => {
    const app = await openToCheckIn();
    const ids: string[] = [];
    for (let time = 0; time < 3; time += 1) ids.push((await saveAny(app.store)).recordId);
    await app.send({ isSessionOver: true });
    const [doubted = '', goesAgain = '', waits = ''] = ids;
    const words = [said(doubted, 'duplicate', 4001, 'same_family')];
    await app.hear({ statuses: words, status_marker: { epoch: 1, ledger_no: 4001 } });
    await set(app, "UPDATE record SET state = 'saved' WHERE id = ?", goesAgain);
    // The server had lost this one before, and has signed for it anew.
    await set(
      app,
      `INSERT INTO receipt SELECT record_id, rev, payload_hash, ledger_no, 2, server_time, key_id,
         signature, answer, stored_at FROM receipt WHERE record_id = ?`,
      waits,
    );
    const { held } = await read(app, { heldAfter: '0' });
    expect(held.map(({ record_id: id }) => id)).toEqual([doubted, waits].sort());
  });

  it('name the households that wait for a sign-in in one order, whatever file each is in', async () => {
    const files: FileSays[] = [];
    for (const fileNo of [2, 1]) {
      const app = await openToCheckIn();
      for (let time = 0; time < 130; time += 1) await saveAny(app.store);
      await app.send({ isSessionOver: true });
      files.push(await read(app, { fileNo, before: files, heldAfter: '0' }));
    }
    const [first, second] = files as [FileSays, FileSays];
    expect([first.held.length, second.held.length]).toEqual([130, 130]);
    const all = [...first.held, ...second.held].sort((one, two) =>
      one.record_id < two.record_id ? -1 : 1,
    );
    expect(reportFrom(first, second).held_listed).toEqual(all.slice(0, MOST.held));
  });
});

describe('the markers', () => {
  const says = (fileNo: number, structure: number, more: Partial<FileSays['markers']>) => ({
    ...{ fileNo, structure, report: null, forms: 4, highestReceipt: null, declined: [] },
    ...{ events: [], held: [], due: [] },
    counts: {
      ...{ saved: 0, received: 0, held: 0, secured: 0, trimmed: 0, stuck: 0, change_not_sent: 0 },
    },
    markers: { epoch: 1, securedUpTo: 0, status: { epoch: 1, ledger_no: 0 }, ...more },
  });

  it('are the lowest among the open files of the member', () => {
    const report = reportFrom(
      says(3, 7, { epoch: 2, securedUpTo: 40, status: { epoch: 2, ledger_no: 30 } }),
      says(1, 7, { epoch: 1, securedUpTo: 900, status: { epoch: 2, ledger_no: 20 } }),
      says(2, 7, { epoch: 2, securedUpTo: 10, status: { epoch: 2, ledger_no: 25 } }),
    );
    expect(report.markers).toEqual({
      ...{ ledger_epoch: 1, secured_up_to: 900, status: { epoch: 2, ledger_no: 20 } },
      ...{ forms: 4, places_version: null },
    });
  });

  it('do not wait for an old file that can never take a later word of the server', () => {
    const report = reportFrom(
      says(3, 7, { securedUpTo: 40, status: { epoch: 1, ledger_no: 30 } }),
      says(1, 6, { securedUpTo: 10 }),
    );
    expect(report.markers).toMatchObject({
      ...{ secured_up_to: 10, status: { epoch: 1, ledger_no: 30 } },
    });
  });
});

it('nothing that the phone says of itself keeps the server from taking the report', async () => {
  const app = await openToCheckIn();
  const report = reportOf({
    ...{ says: [await read(app)], here: HERE, report: REPORT, formInUse: null },
    ...{ phoneTime: '2027-03-08T06:12:50Z', placesVersion: null },
    facts: {
      ...{ app_version: '', app_build: NaN, platform: 'android', os_version: '14\0' },
      model: 'ಮಾದರಿ '.repeat(50),
      cipher_version: '4.6.1',
      rooted: null,
      free_space_mb: 1e12,
    },
  });
  expect(refusedFor(report)).toEqual([]);
  expect(report).toMatchObject({ app_build: 0, os_version: '14', free_space_mb: 2 ** 31 - 1 });
  expect([...report.model]).toHaveLength(100);
});

it('every other file of the member is named by its number and by what waits in it', async () => {
  const kept = { because: 'key_absent' as const, memberKnows: true, opensAgain: false };
  const files = [
    { ...FILE, waiting: 7, kept },
    { ...FILE, fileNo: 2, waiting: 3, kept: { ...kept, opensAgain: true } },
    { ...FILE, fileNo: 3, waiting: 5 },
  ];
  const says = await read(await openToCheckIn(), { fileNo: 3 });
  const report = reportOf({
    ...{ says: [says], here: { ...HERE, files }, report: REPORT, facts: FACTS },
    ...{ phoneTime: '2027-03-08T06:12:50Z', formInUse: 1, placesVersion: 3 },
  });
  expect(report.file_no).toBe(3);
  expect(report.kept_files).toEqual([
    { file_no: 1, unsent: 7 },
    { file_no: 2, unsent: 3 },
  ]);
});
