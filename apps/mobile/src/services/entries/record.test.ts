/** @jest-environment node */
import { VERSION_1 } from '@/services/form-engine/testing';
import {
  ANNA,
  fillIn,
  openStoreOn,
  PLACE,
  syntheticHouseholds,
} from '@/services/record-store/testing';
import { RecordStoreError, type RecordStoreTrouble } from '@/services/record-store/trouble';
import { STEPS } from '@/storage/migrations/steps';
import { PhoneFolder } from '@/storage/node/phone';
import type { Value } from '@/storage/ports';

import { beginChange } from './change';
import { readList, villageNames } from './list';
import { createEntriesRead } from './read';
import { readRecord, type RecordParts } from './record';
import { become, begin, DAY_MS, putMixed, save } from './testing';

const [household] = syntheticHouseholds(1, 18);
if (household === undefined) throw new Error('No household was made.');

const VILLAGE = { id: PLACE.village_id, names: { en: 'Sample', kn: 'ಮಾದರಿ' } };
const held = { versionNo: 1, status: 'published' as const, startsAt: null, definition: VERSION_1 };

/** A phone whose clock the test moves, with the store of one member open. */
async function openedPhone() {
  const time = { now: new Date('2027-03-01T04:00:00Z') };
  const clock = { now: () => time.now };
  const { member, store } = await openStoreOn(new PhoneFolder(), ANNA, STEPS, clock);
  const later = (ms: number) => (time.now = new Date(time.now.getTime() + ms));
  const parts: RecordParts = {
    records: store,
    forms: { get: (version) => (version === 1 ? held : null) },
    places: { get: (id) => Promise.resolve(id === VILLAGE.id ? (VILLAGE as never) : null) },
  };
  const entries = createEntriesRead(store, { keptWaiting: () => 0, othersWaiting: () => 0 });
  return { time, later, member, store, parts, entries };
}

describe('one saved household', () => {
  /** With every answer of a whole family, saved in the evening of the 7th by the clock of India. */
  async function saved(columns: Readonly<Record<string, Value>> = {}) {
    const app = await openedPhone();
    app.time.now = new Date('2027-03-06T19:00:00Z');
    const { draftId, final } = await fillIn(app.store, household!);
    await app.store.save(draftId, final);
    if (Object.keys(columns).length > 0) await become(app.member, draftId, columns);
    return { ...app, id: draftId, final, read: () => readRecord(app.parts, draftId) };
  }

  it('says all that the family has said, as it was asked on the day of the Save', async () => {
    const { read, final, id } = await saved();
    const record = await read();
    expect(record).toMatchObject({
      ...{ id, reference: 'K7FM-0001', headName: household!.members[0]?.name_kn, place: VILLAGE },
      ...{ word: 'on_this_phone', withLeader: false, canChange: true, isOpen: false },
      ...{ savedAt: '2027-03-06T19:00:00Z' },
      said: { definition: VERSION_1, atHome: 'yes', today: '2027-03-07', answers: final.answers },
    });
    if (typeof record?.said !== 'object') throw new Error('No answers are shown.');
    expect(record.said.persons).toHaveLength(household!.members.length);
  });

  it('says what its newest revision says, also of a change that the server does not have', async () => {
    const { read, store, id, final, member } = await saved();
    await store.openChangeDraft(id);
    expect(await read()).toMatchObject({ isOpen: true, canChange: true });
    const answers = { ...final.answers, mobile: '0123456789' };
    await store.save(id, { ...final, answers });
    await become(member, id, { state: 'received', change_not_sent: 1 });
    expect(await read()).toMatchObject({
      ...{ word: 'needs_attention', canChange: false, isOpen: false, said: { answers } },
    });
  });

  it.each(['received', 'held', 'secured'])('cannot be changed once it is %s', async (state) => {
    const { read } = await saved({ state });
    expect(await read()).toMatchObject({ word: 'sent', canChange: false });
    expect(typeof (await read())?.said).toBe('object');
  });

  it('is a summary once it was trimmed, with no answer in it', async () => {
    const { read } = await saved({ state: 'trimmed' });
    const record = await read();
    expect(record).toMatchObject({
      ...{ headName: household!.members[0]?.name_kn, reference: 'K7FM-0001', place: VILLAGE },
      ...{ said: 'summary', word: 'sent', canChange: false },
    });
    expect(JSON.stringify(record)).not.toContain(household!.mobile);
  });

  it('shows neither a name nor an answer of a family that was erased, trimmed or not', async () => {
    const { read } = await saved({ state: 'secured', server_status: 'erased' });
    const record = await read();
    expect(record).toMatchObject({ headName: null, said: 'summary', reference: 'K7FM-0001' });
    expect(JSON.stringify(record)).not.toContain(household!.members[0]?.name_kn);
  });

  it('is there without its answers where this app cannot draw their form', async () => {
    const { read, parts } = await saved();
    Object.assign(parts, { forms: { get: () => ({ ...held, definition: { format: 9 } }) } });
    expect(await read()).toMatchObject({ said: 'not_yet', canChange: true });
    Object.assign(parts, { forms: { get: () => null } });
    expect(await read()).toMatchObject({ said: 'not_yet' });
  });

  it('is there without its place where the list of places cannot be opened', async () => {
    const { read, parts } = await saved();
    Object.assign(parts, { places: { get: () => Promise.reject(new Error('No list.')) } });
    expect(await read()).toMatchObject({ place: null, said: { atHome: 'yes' } });
  });

  it('is none where only a form was begun, or nothing at all', async () => {
    const { parts, store } = await openedPhone();
    expect(await readRecord(parts, await begin(store, 'Anjali'))).toBeNull();
    expect(await readRecord(parts, 'none')).toBeNull();
  });
});

describe('the wish to change one', () => {
  const settled = () => Promise.resolve();
  const refusing = (...troubles: readonly RecordStoreTrouble[]) => {
    const left = [...troubles];
    const openChangeDraft = jest.fn(() => {
      const trouble = left.shift();
      return trouble === undefined
        ? Promise.resolve({} as never)
        : Promise.reject(new RecordStoreError(trouble));
    });
    return { openChangeDraft };
  };

  it.each([
    ['already_open', 'open'],
    ['not_saved', 'sent'],
    ['storage_full', 'full'],
    ['storage_failed', 'failed'],
    ['not_there', 'failed'],
  ] as const)('that the store refuses with %s has come to: %s', async (trouble, became) => {
    expect(await beginChange({ records: refusing(trouble), whenSettled: settled }, 'r')).toBe(
      became,
    );
  });

  it('waits for the request that it is in, and once more where a run was faster', async () => {
    const order: string[] = [];
    const records = refusing('sending', 'sending');
    const whenSettled = (id: string) => {
      order.push(`${id} after ${records.openChangeDraft.mock.calls.length}`);
      return Promise.resolve();
    };
    expect(await beginChange({ records, whenSettled }, 'r')).toBe('open');
    expect(order).toEqual(['r after 0', 'r after 1', 'r after 2']);
  });
});

describe('the lines of My entries', () => {
  const NOW = new Date('2027-03-10T04:00:00Z');

  it('say of each what tells it from another one', async () => {
    const { store, entries, parts, member, later } = await openedPhone();
    const old = await begin(store, ' Old  name ');
    later(8 * DAY_MS);
    const sent = await save(store, 'Anjali');
    await become(member, sent, { state: 'received' });
    later(60_000);
    const changing = await save(store, 'Bhavani');
    await store.openChangeDraft(changing);
    const { lines, counts, hasMore } = await readList(
      { entries, places: parts.places, now: new Date('2027-03-09T04:01:00Z') },
      null,
      50,
    );
    const nothing = { withLeader: false, isOld: false, isChange: false, village: VILLAGE.names };
    expect(lines).toEqual([
      {
        ...{ ...nothing, id: changing, kind: 'draft', word: 'draft', headName: 'Bhavani' },
        ...{ reference: null, isChange: true, at: '2027-03-09T04:01:00Z' },
      },
      {
        ...{ ...nothing, id: sent, kind: 'saved', word: 'sent', headName: 'Anjali' },
        ...{ reference: 'K7FM-0001', at: '2027-03-09T04:00:00Z' },
      },
      {
        ...{ ...nothing, id: old, kind: 'draft', word: 'draft', headName: 'Old name' },
        ...{ reference: null, isOld: true, at: '2027-03-01T04:00:00Z' },
      },
    ]);
    expect(counts).toEqual({ draft: 2, on_this_phone: 0, sent: 1, needs_attention: 0 });
    expect(hasMore).toBe(false);
  });

  it('name no family that was erased, also while the phone still has its name', async () => {
    const { store, entries, parts, member } = await openedPhone();
    const id = await save(store, 'Anjali');
    await become(member, id, { state: 'secured', server_status: 'erased' });
    const { lines } = await readList({ entries, places: parts.places, now: NOW }, null, 50);
    expect(lines).toMatchObject([{ id, headName: null, reference: 'K7FM-0001' }]);
    expect((await store.getRecord(id))?.headName).toBe('Anjali');
  });

  it('are as many as are asked for, and the numbers of the chips are those of all', async () => {
    const app = await openedPhone();
    await putMixed(app);
    const list = (chip: Parameters<typeof readList>[1], most: number) =>
      readList({ entries: app.entries, places: app.parts.places, now: NOW }, chip, most);
    const counts = { draft: 2, on_this_phone: 3, sent: 8, needs_attention: 2 };
    expect(await list(null, 4)).toMatchObject({ counts, hasMore: true });
    expect((await list(null, 4)).lines).toHaveLength(4);
    expect(await list(null, 15)).toMatchObject({ counts, hasMore: false });
    const attention = await list('needs_attention', 4);
    expect(attention.lines.map(({ headName }) => headName)).toEqual(['change not sent', 'stuck']);
    expect(attention).toMatchObject({ counts, hasMore: false });
  });

  it('ask for each village once, and stand there without a name where that fails', async () => {
    const get = jest.fn((id: string) =>
      id === 'broken' ? Promise.reject(new Error('No list.')) : Promise.resolve(null),
    );
    const nameOf = villageNames({ get });
    expect(await Promise.all(['a', 'a', 'broken', null, 'a'].map(nameOf))).toEqual(
      Array(5).fill(null),
    );
    expect(get.mock.calls).toEqual([['a'], ['broken']]);
  });
});
