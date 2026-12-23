/** @jest-environment node */
import { fillIn, openStoreOn, saveAny, syntheticHouseholds } from '@/services/record-store/testing';
import type { RecordStore } from '@/services/record-store/store';
import { PhoneFolder } from '@/storage/node/phone';

import { holdingsForLog, readHoldings, recordsSection } from './records';

let mockStore: RecordStore | null = null;
jest.mock('@/services/local-store', () => ({ localStore: { records: () => mockStore } }));
jest.mock('@/services/collection/app-form', () => ({}));

const said = async () =>
  Object.fromEntries(
    (await recordsSection.lines(() => true)).map(({ id, value, ok }) => [id, [value, ok]]),
  );

describe('what the phone holds', () => {
  beforeEach(() => jest.spyOn(console, 'info').mockImplementation());
  afterEach(() => jest.restoreAllMocks());

  it('is the records, how many have the bytes that were saved, and the unfinished forms', async () => {
    const { store } = await openStoreOn(new PhoneFolder());
    expect(holdingsForLog(await readHoldings(store))).toBe('store 0 0 none');
    for (const household of syntheticHouseholds(3)) {
      const { draftId, final } = await fillIn(store, household);
      await store.save(draftId, final);
    }
    await store.createDraft(1, 'review');
    expect(holdingsForLog(await readHoldings(store))).toBe('store 3 3 review');
    // The storage lets nobody change a revision, so the check itself has to find one wrong here.
    const wrong = [{ recordId: 'one', rev: 1 }];
    const verifyAllHashes = () => Promise.resolve({ looked: 3, wrong });
    mockStore = { ...store, verifyAllHashes };
    expect(holdingsForLog(await readHoldings(mockStore))).toBe('store 3 2 review');
    expect(await said()).toMatchObject({
      all: ['3', null],
      verified: ['2 of 3', false],
      drafts: ['review', null],
    });
  });

  it('is counted by state, and all of them together', async () => {
    const { store } = await openStoreOn(new PhoneFolder());
    mockStore = store;
    for (let one = 0; one < 3; one += 1) await saveAny(store);
    const nothing = { received: ['0', null], held: ['0', null], secured: ['0', null] };
    expect(await said()).toEqual({
      all: ['3', null],
      saved: ['3', null],
      ...nothing,
      trimmed: ['0', null],
      verified: ['3 of 3', true],
      drafts: ['none', null],
      'newest-form': ['1', null],
      'newest-flags': ['none', null],
      'newest-location': ['rule_off', null],
    });
  });

  it('names the form of the newest household, the checks passed in it, and whether it has a location', async () => {
    const { store } = await openStoreOn(new PhoneFolder());
    mockStore = store;
    const none = {
      'newest-form': ['none', null],
      'newest-flags': ['none', null],
      'newest-location': ['none', null],
    };
    expect(await said()).toMatchObject(none);
    const [first, second] = syntheticHouseholds(2);
    const at = '2026-12-23T10:00:00Z';
    const reading = { lat_ud: 10_123_456, lon_ud: 70_654_321, accuracy_m: 9, at };
    for (const [household, more] of [
      [first, {}],
      [second, { flags: ['head_under_18', 'same_name_twice'], location: reading }],
    ] as const) {
      if (household === undefined) throw new Error('no household');
      const { draftId, final } = await fillIn(store, household);
      await store.save(draftId, { ...final, ...more });
    }
    const all = await said();
    expect(all).toMatchObject({
      'newest-form': ['1', null],
      'newest-flags': ['head_under_18, same_name_twice', null],
      'newest-location': ['reading', null],
    });
    // Whether there is one, and never where that is.
    expect(JSON.stringify(all)).not.toMatch(/10_?123|70_?654/);
  });

  it('is nothing where nobody is signed in', async () => {
    mockStore = null;
    expect(await said()).toEqual({ member: ['nobody', null] });
  });
});
