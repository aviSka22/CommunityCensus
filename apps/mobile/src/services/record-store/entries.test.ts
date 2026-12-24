/** @jest-environment node */
import { STEPS } from '@/storage/migrations/steps';
import { PhoneFolder } from '@/storage/node/phone';

import { ANNA, openStoreOn, PLACE, saveAny } from './testing';

/** Two households, saved one after the other. The first is Received, and was returned since. */
async function phoneWithTwo() {
  let now = Date.parse('2027-03-08T05:46:03Z');
  const clock = { now: () => new Date((now += 60_000)) };
  const phone = new PhoneFolder();
  const { store, member } = await openStoreOn(phone, ANNA, STEPS, clock);
  const [first, second] = [await saveAny(store), await saveAny(store)];
  await member.database.write((transaction) =>
    transaction.run(
      "UPDATE record SET state = 'received', server_status = 'returned' WHERE id = ?",
      first.recordId,
    ),
  );
  return { store, first, second };
}

describe('one saved household', () => {
  it('is told with its marks, its times and whether a change of it is open', async () => {
    const { store, first, second } = await phoneWithTwo();
    expect(await store.entries.get(first.recordId)).toEqual({
      ...{ id: first.recordId, reference: 'K7FM-0001', headName: null },
      ...{ villageId: PLACE.village_id, state: 'received', serverStatus: 'returned' },
      ...{ isHeld: false, isStuck: false, isChangeNotSent: false, isOpen: false },
      ...{ firstSavedAt: first.savedAt, lastSavedAt: first.savedAt },
    });
    const isOpen = async () => (await store.entries.get(second.recordId))?.isOpen;
    expect(await isOpen()).toBe(false);
    await store.openChangeDraft(second.recordId);
    expect(await isOpen()).toBe(true);
    const draft = await store.getDraft(second.recordId);
    const { savedAt } = await store.save(second.recordId, {
      ...{ answers: draft?.answers ?? {}, persons: {}, location: { reason: 'rule_off' } },
      ...{ consent: { at: second.savedAt, notice_version: 1 }, flags: [], atHome: 'yes' },
    });
    expect(await store.entries.get(second.recordId)).toMatchObject({
      ...{ isOpen: false, firstSavedAt: second.savedAt, lastSavedAt: savedAt },
    });
    expect(savedAt > second.savedAt).toBe(true);
  });

  it('is none where nothing was saved with this ID', async () => {
    const { store } = await phoneWithTwo();
    const { recordId } = await store.createDraft(1, 'meeting');
    expect(await store.entries.get(recordId)).toBeNull();
    expect(await store.entries.get('none')).toBeNull();
  });
});

it('says which of some households are here, and a form that was only begun is none', async () => {
  const { store, first, second } = await phoneWithTwo();
  const { recordId: begun } = await store.createDraft(1, 'meeting');
  const { whichAreHere } = store.entries;
  expect(await whichAreHere([second.recordId, 'none', begun])).toEqual(new Set([second.recordId]));
  expect(await whichAreHere([first.recordId, second.recordId])).toEqual(
    new Set([first.recordId, second.recordId]),
  );
  expect(await whichAreHere([])).toEqual(new Set());
});
