/** What a phone says of itself at a check-in, and what the server keeps of that (PA-32, PA-33, PA-47). */
import assert from 'node:assert/strict';
import test from 'node:test';

import { STRUCTURE_VERSION } from '@/storage/migrations/steps';

import { APP } from '../runner/app';
import { inDatabase } from '../runner/copies';
import { seededHouseholds } from '../runner/households';
import { reportsIn, TestPhone } from '../runner/phone';

type Row = Readonly<Record<string, unknown>>;

const CHECK_INS = 20;

/** The rows of one table that are about who is at work on this phone, in the order of a column. */
const rowsOf = (table: string, order: string, { app }: TestPhone): readonly Row[] =>
  JSON.parse(
    inDatabase(
      `SELECT coalesce(json_agg(t ORDER BY ${order}), '[]') FROM ${table} t
       WHERE member_id = '${app.memberId}'`,
    ),
  ) as Row[];
const reportsOf = (phone: TestPhone) => rowsOf('device_report', 'file_no', phone);
const eventsOf = (phone: TestPhone) => rowsOf('phone_event', 'received_at', phone);

/** What the phone holds itself, by the names of the columns. */
async function asItStands(phone: TestPhone): Promise<Row> {
  const { records, receipts } = await phone.rows();
  const inState = (state: string) => records.filter((one) => one['state'] === state).length;
  const flagged = (flag: string) => records.filter((one) => one[flag] === 1).length;
  return {
    counts: {
      ...{ saved: inState('saved'), received: inState('received'), held: inState('held') },
      ...{ secured: inState('secured'), trimmed: inState('trimmed') },
      ...{ stuck: flagged('stuck'), change_not_sent: flagged('change_not_sent') },
    },
    highest_receipt_epoch: 1,
    highest_receipt_no: Math.max(...receipts.map((one) => Number(one['ledger_no']))),
    app_version: APP.version,
    app_build: APP.build,
    platform: 'android',
    os_version: '14',
    model: 'Synthetic One',
    schema_version: STRUCTURE_VERSION,
  };
}
const only = (row: Row | undefined, names: Row) =>
  Object.fromEntries(Object.keys(names).map((name) => [name, row?.[name]]));

/** So many families of one village did not agree. */
async function declined(phone: TestPhone, count: number): Promise<string> {
  const { store } = phone.app;
  const [{ place } = { place: { village_id: '' } }] = seededHouseholds(1720, 1);
  for (let family = 0; family < count; family += 1) {
    const { recordId } = await store.createDraft(1, 'meeting');
    await store.decline(recordId, place.village_id);
  }
  return place.village_id;
}

/** The file of who is at work here does not open any more, because its key is gone. */
async function loseKey(phone: TestPhone): Promise<{ readonly findKey: () => void }> {
  const name = `dbkey.${phone.app.memberId}`;
  const { keys } = phone.folder;
  const key = keys.get(name) ?? '';
  await phone.close();
  keys.delete(name);
  await phone.start({ isSetAside: true });
  return { findKey: () => keys.set(name, key) };
}

test('checkin-contents', async () => {
  const phones = await Promise.all(
    [3, 4, 5].map((count) => TestPhone.with(seededHouseholds(1700 + count, count))),
  );
  for (const [number, phone] of phones.entries()) {
    for (let time = 0; time < CHECK_INS; time += 1) {
      if (time % 7 === number) await phone.save(seededHouseholds(1710 + time, 1));
      await phone.sync();
    }
    assert.equal(reportsIn(phone.exchanges).length, CHECK_INS);
    const [row, ...others] = reportsOf(phone);
    const expected = await asItStands(phone);
    assert.deepEqual(only(row, expected), expected);
    assert.deepEqual([row?.['report_counter'], others.length], [CHECK_INS, 0]);
  }
});

test('kept-file-report', async (t) => {
  const phone = await TestPhone.with(seededHouseholds(1730, 4));
  const village = await declined(phone, 2);
  await phone.sync();
  await phone.save(seededHouseholds(1731, 7));
  const { findKey } = await loseKey(phone);
  await phone.save(seededHouseholds(1732, 1));

  await t.test('one request for both files, and one row for each', async () => {
    const from = phone.exchanges.length;
    for (let time = 0; time < CHECK_INS; time += 1) await phone.sync();
    assert.equal(reportsIn(phone.exchanges.slice(from)).length, CHECK_INS);
    const [kept, current, ...others] = reportsOf(phone);
    assert.deepEqual([kept?.['file_no'], current?.['file_no'], others.length], [1, 2, 0]);
    assert.equal(kept?.['file_id'], current?.['file_id']);
    // Of the file that does not open only the number of what waits in it is new.
    assert.deepEqual(kept?.['declined'], { [village]: 2 });
    assert.deepEqual(kept?.['counts'], { ...(kept?.['counts'] as object), saved: 7, received: 4 });
    const expected = await asItStands(phone);
    assert.deepEqual(only(current, expected), expected);
  });

  await t.test('its event is told once', () => {
    assert.deepEqual(
      eventsOf(phone).map(({ kind, detail }) => [kind, detail]),
      [['store_event', { reason: 'key_absent', file_no: 1 }]],
    );
  });

  await t.test('and when it opens again nothing waits in it any more', async () => {
    await phone.close();
    findKey();
    await phone.start();
    await phone.sync();
    const [kept, current] = reportsOf(phone);
    assert.equal((kept?.['counts'] as Row)['saved'], 0);
    assert.equal((current?.['counts'] as Row)['saved'], 0);
    await phone.mustHold({ received: 12, onServer: 12 });
  });
});

test('events-once', async () => {
  const phone = await TestPhone.with(seededHouseholds(1740, 3));
  await phone.serverFails({ name: 'corrupt_signature', count: 1 });
  // Five answers of the server are lost on their way.
  phone.network = ({ path }) => (path === '/v1/sync/checkin' ? 'cut-before-reply' : null);
  for (let time = 0; time < 5; time += 1) await phone.sync();
  phone.network = () => null;
  await phone.sync();
  const told = reportsIn(phone.exchanges).map(({ events }) => events);
  assert.equal(told.length, 6);
  const [first] = told;
  assert.deepEqual(
    first?.map(({ kind, detail }) => [kind, detail]),
    [['failed_receipts', { count: 3 }]],
  );
  for (const events of told) assert.deepEqual(events, first);
  assert.deepEqual(
    eventsOf(phone).map(({ id }) => id),
    first?.map((event) => event.event_id),
  );
  // The server has said that it has it.
  await phone.sync();
  assert.deepEqual(reportsIn(phone.exchanges).at(-1)?.events, []);
  assert.equal(eventsOf(phone).length, 1);
});
