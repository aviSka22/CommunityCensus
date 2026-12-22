/** @jest-environment node */
import { fillIn, openStoreOn, syntheticHouseholds } from '@/services/record-store/testing';
import { PhoneFolder } from '@/storage/node/phone';

import { heldForLog, heldLines, readHeld, timingForLog, timingLines } from './store-lines';

describe('what the phone holds', () => {
  it('is the records, how many have the bytes that were saved, and the unfinished forms', async () => {
    const { store } = await openStoreOn(new PhoneFolder());
    expect(heldForLog(await readHeld(store))).toBe('store 0 0 none');
    for (const household of syntheticHouseholds(3)) {
      const { draftId, final } = await fillIn(store, household);
      await store.save(draftId, final);
    }
    await store.createDraft(1, 'review');
    expect(heldForLog(await readHeld(store))).toBe('store 3 3 review');
    // The storage lets nobody change a revision, so the check itself has to find one wrong here.
    const wrong = [{ recordId: 'one', rev: 1 }];
    const verifyAllHashes = () => Promise.resolve({ looked: 3, wrong });
    const held = await readHeld({ ...store, verifyAllHashes });
    expect(heldLines(held)).toEqual([
      ['store-records', 'Records: 3 held, 2 verified'],
      ['store-drafts', 'Drafts: review'],
    ]);
    expect(heldForLog(held)).toBe('store 3 2 review');
  });
});

describe('the time that three things take', () => {
  it('is the median of each, and says how many were taken', () => {
    const taken = { add_household: [300, 100, 200], step: [40, 60], save: [] };
    expect(timingLines(taken)).toEqual([
      ['timing-add_household', 'add_household: 200 ms, median of 3'],
      ['timing-step', 'step: 50 ms, median of 2'],
      ['timing-save', 'save: - ms, median of 0'],
    ]);
    expect(timingForLog(taken)).toEqual([
      'timing add_household 3 200',
      'timing step 2 50',
      'timing save 0 -',
    ]);
  });
});
