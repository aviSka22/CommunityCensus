/** @jest-environment node */
import {
  foundIn,
  PLACE,
  rowsIn,
  rowsOf,
  saveOne,
  syntheticHouseholds,
} from '@/services/record-store/testing';
import { comparisonKey } from '@/services/text/comparison-key';
import type { Transaction } from '@/storage/database';
import { failing } from '@/storage/node/phone';

import type { CheckinAnswer } from './answer-part';
import { openToCheckIn, said } from './checkin-testing';
import {
  ALL,
  bytesOn,
  checkIn,
  DAY,
  heldFor,
  markerFor,
  MINUTE,
  serverTime,
  statesOn,
} from './trim-testing';

const LATER = 7 * DAY + MINUTE;

/**
 * Families of the generator, sent and secured. Each name stands in no other one, and the key that
 * it is compared by is written otherwise.
 */
async function openFamilies(count = 3) {
  const opened = await openToCheckIn();
  const { store, server } = opened;
  const families = [];
  for (const [at, household] of syntheticHouseholds(count, 17).entries()) {
    const names = household.members.map(({ name_kn: name }, person) => `${name} N${at}-${person}.`);
    const members = household.members.map((one, person) => ({ ...one, name_kn: names[person]! }));
    const { recordId: id } = await saveOne(store, { ...household, members });
    const [head = '', ...others] = names;
    families.push({ id, head, others, mobile: household.mobile });
  }
  await opened.send();
  await opened.hear({ secured: markerFor(server.current, ALL) }, server.keys);
  return { ...opened, families, ids: families.map(({ id }) => id) };
}
const erased = (ids: readonly string[]) => ({
  statuses: ids.map((id, at) => said(id, 'erased', 2001 + at)),
  status_marker: { epoch: 1, ledger_no: 2100 },
});

describe('what stays of a household that was trimmed', () => {
  it('is its summary, its receipt and the name of its head: no revision and no mobile number', async () => {
    const opened = await openFamilies();
    const { member, phone, families, ids, clock } = opened;
    const before = await rowsOf(member);
    const keys = await rowsIn(member, 'household_key');
    await checkIn(opened, 7 * DAY);
    clock.time = new Date('2027-03-15T07:00:00Z');
    expect(await checkIn(opened, LATER)).toEqual({ asked: ids, changed: ['records'] });

    const { records, revisions, receipts } = await rowsOf(member);
    expect(revisions).toEqual([]);
    expect(receipts).toEqual(before.receipts);
    expect(records).toEqual(
      before.records.map((record) => ({
        ...record,
        ...{ state: 'trimmed', trimmed_at: '2027-03-15T07:00:00Z' },
      })),
    );
    expect(records.map((record) => record['head_name'])).toEqual(families.map(({ head }) => head));
    expect(await rowsIn(member, 'household_key')).toEqual(
      keys.map((key) => ({ ...key, mobile: null })),
    );
    const gone = families.flatMap(({ others, mobile }) => [...others, mobile]);
    expect(gone.length).toBeGreaterThan(6);
    expect(foundIn(phone, gone)).toEqual([]);
  });

  it('is enough to see that a family is counted already, by the name of its head', async () => {
    const opened = await openFamilies();
    const { store, families, ids } = opened;
    const [{ head, mobile }] = families as [(typeof families)[0]];
    const alike = (answers: Readonly<Record<string, string>>) =>
      store.phoneMatches({ recordId: 'the form that is open', answers, persons: [], place: PLACE });
    const [first] = ids;
    expect(await alike({ mobile })).toMatchObject([{ recordId: first, because: 'mobile', mobile }]);
    await checkIn(opened, 7 * DAY);
    await checkIn(opened, LATER);
    expect(await alike({ head_name: head, mobile })).toMatchObject([
      { recordId: first, because: 'name', headName: head, mobile: null, reference: 'K7FM-0001' },
    ]);
    // The number is gone from this phone. Whether it is counted, the server still says.
    expect(await alike({ mobile })).toEqual([]);
  });

  it('can still be read and counted, and never changed: the server has it', async () => {
    const opened = await openFamilies();
    const { store, families, ids } = opened;
    await checkIn(opened, 7 * DAY);
    await checkIn(opened, LATER);
    for (const { id, head } of families) {
      expect(await store.getRecord(id)).toMatchObject({ state: 'trimmed', headName: head });
      expect(await store.readRevision(id, 1)).toBeNull();
      await expect(store.openChangeDraft(id)).rejects.toMatchObject({ trouble: 'not_saved' });
    }
    expect(await store.countByState()).toMatchObject({ saved: 0, trimmed: ids.length });
    expect(await store.countWaiting()).toBe(0);
    expect(await store.verifyAllHashes()).toMatchObject({ wrong: [] });
  });

  it.each([
    ['before its trim', LATER],
    ['only after its trim', LATER + DAY],
  ])(
    'erased-stub: has no name of its head where the family asked to be erased %s',
    async (_when, after) => {
      const opened = await openFamilies();
      const { member, phone, families, ids } = opened;
      const [gone, ...others] = families as [(typeof families)[0], (typeof families)[0]];
      const words = [gone.head, comparisonKey(gone.head)];
      expect(new Set(words).size).toBe(2);
      expect(foundIn(phone, words)).toEqual(words);
      await checkIn(opened, 7 * DAY);
      const spoil = (answer: CheckinAnswer) => ({ ...answer, ...erased([gone.id]) });
      if (after > LATER) await checkIn(opened, LATER);
      await checkIn(opened, after, { spoil });

      expect(await statesOn(member)).toEqual(Object.fromEntries(ids.map((id) => [id, 'trimmed'])));
      const names = [null, ...others.map(({ head }) => head)];
      expect((await rowsOf(member)).records.map((record) => record['head_name'])).toEqual(names);
      const keys = await rowsIn(member, 'household_key');
      expect(keys.map((key) => key['head_name'])).toEqual(names);
      expect(keys.map((key) => key['head_key'] === null)).toEqual([true, false, false]);
      expect(foundIn(phone, words)).toEqual([]);
      // It is still a household with a reference and a receipt.
      const { records, receipts } = await rowsOf(member);
      expect(records[0]).toMatchObject({ server_status: 'erased', received_rev: 1 });
      expect(receipts).toHaveLength(3);
    },
  );

  it('is in a file that was written anew where something went, and at no other check-in', async () => {
    const opened = await openFamilies();
    let anew = 0;
    opened.phone.fault = (step) => void (anew += Number(step.includes('VACUUM')));
    const seen: number[] = [];
    for (const after of [DAY, 7 * DAY, LATER, LATER + MINUTE]) {
      await checkIn(opened, after);
      seen.push(anew);
    }
    expect(seen).toEqual([0, 0, 1, 1]);
  });

  it('is all of it where the family asked to be erased and the trim is not yet due', async () => {
    const opened = await openFamilies();
    const { member } = opened;
    const before = await rowsOf(member);
    const spoil = (answer: CheckinAnswer) => ({ ...answer, ...erased(opened.ids) });
    await checkIn(opened, DAY, { spoil });
    const { records, revisions } = await rowsOf(member);
    expect(revisions).toEqual(before.revisions);
    expect(records.map((record) => record['head_name'])).toEqual(
      before.records.map((record) => record['head_name']),
    );
  });
});

/**
 * Eight households, in the order in which they were saved, and how long each is, in words of 16
 * bytes; and in which order five of them are trimmed. SQLite moves rows from page to page while
 * this happens. It leaves the copy of one that stood on another page, and trims it later.
 */
const LONG = [33, 44, 53, 28, 72, 72, 21, 79];
const TRIMMED = [7, 1, 3, 5, 4];

async function openEight() {
  const opened = await openToCheckIn();
  const { member, server } = opened;
  let count = 0;
  const words: string[] = [];
  const save = async ({ run }: Transaction, id: string, length: number, dueAt: string) => {
    const bytes = Array.from({ length }, () => `<${String((count += 1)).padStart(14, '0')}>`);
    words.push(...(TRIMMED.includes(Number(id.slice(-1))) ? bytes : []));
    const hash = id.slice(-1).repeat(64);
    await run(
      `INSERT INTO record (id, reference, state, latest_rev, received_rev, form_version,
         village_id, first_saved_at, last_saved_at, trim_at)
       VALUES (?, ?, 'secured', 1, 1, 1, 'v', 't', 't', ?)`,
      ...[id, `reference ${id}`, dueAt],
    );
    await run(
      `INSERT INTO revision (record_id, rev, bytes, hash, form_version, saved_at)
       VALUES (?, 1, ?, ?, 1, '2027-03-08T05:46:03Z')`,
      ...[id, new TextEncoder().encode(bytes.join('')), hash],
    );
    await run(
      `INSERT INTO receipt (record_id, rev, payload_hash, ledger_epoch, ledger_no, server_time,
         key_id, signature, answer, stored_at)
       VALUES (?, 1, ?, 1, ?, 't', 'k', 's', 'received', 't')`,
      ...[id, hash, 1000 + count],
    );
  };
  for (const [at, length] of LONG.entries()) {
    const place = TRIMMED.indexOf(at + 1);
    const dueAt = serverTime(place < 0 ? 100 * DAY : (place + 1) * MINUTE);
    const id = `00000000-0000-4000-8000-${String(at + 1).padStart(12, '0')}`;
    await member.database.write((transaction) => save(transaction, id, length, dueAt));
  }
  await checkIn(opened, DAY);
  const signed = (answer: CheckinAnswer, asked: Parameters<typeof heldFor>[2]) => ({
    ...answer,
    held: heldFor(server.current, answer.server_time, asked),
  });
  return { ...opened, words, trim: () => checkIn(opened, DAY + MINUTE, { spoil: signed }) };
}

describe('the copy that SQLite leaves on another page', () => {
  it('goes with the trim', async () => {
    const { phone, member, words, trim } = await openEight();
    expect(foundIn(phone, words)).toEqual(words);
    expect((await trim()).asked.map((id) => Number(id.slice(-1)))).toEqual(TRIMMED);
    expect(await bytesOn(member)).toHaveLength(LONG.length - TRIMMED.length);
    expect(foundIn(phone, words)).toEqual([]);
  });

  it('is what the statements of the trim alone leave there', async () => {
    const { phone, member, words, trim } = await openEight();
    phone.fault = failing(/VACUUM/, 13);
    expect((await trim()).changed).toEqual(['records']);
    // The phone was too full to write the file anew. Nothing else is held back by that.
    expect(await bytesOn(member)).toHaveLength(LONG.length - TRIMMED.length);
    expect(foundIn(phone, words)).not.toEqual([]);
    phone.fault = () => undefined;
    await member.database.writeAnew();
    expect(foundIn(phone, words)).toEqual([]);
  });
});
