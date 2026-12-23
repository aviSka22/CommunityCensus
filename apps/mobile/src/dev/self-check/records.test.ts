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
    });
  });

  it('names the form of the newest household, and the checks that were passed in it', async () => {
    const { store } = await openStoreOn(new PhoneFolder());
    mockStore = store;
    const none = { 'newest-form': ['none', null], 'newest-flags': ['none', null] };
    expect(await said()).toMatchObject(none);
    const [first, second] = syntheticHouseholds(2);
    for (const [household, flags] of [
      [first, []],
      [second, ['head_under_18', 'same_name_twice']],
    ] as const) {
      if (household === undefined) throw new Error('no household');
      const { draftId, final } = await fillIn(store, household);
      await store.save(draftId, { ...final, flags });
    }
    expect(await said()).toMatchObject({
      'newest-form': ['1', null],
      'newest-flags': ['head_under_18, same_name_twice', null],
    });
  });

  it('is nothing where nobody is signed in', async () => {
    mockStore = null;
    expect(await said()).toEqual({ member: ['nobody', null] });
  });
});
