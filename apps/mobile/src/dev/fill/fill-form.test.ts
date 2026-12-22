/** @jest-environment node */
import { createCollection } from '@/services/collection/fixed/flow';
import { createTiming } from '@/services/collection/timing';
import { openStoreOn } from '@/services/record-store/testing';
import { isFormatOne } from '@/services/record-store/testing-format';
import type { RecordContent } from '@/services/record-store/types';
import { PhoneFolder } from '@/storage/node/phone';

import { fillForm, givenHousehold } from './fill-form';

async function startOn(phone: PhoneFolder) {
  const { store } = await openStoreOn(phone);
  const form = createCollection({
    records: () => store,
    freeBytes: () => 1e10,
    clock: { now: () => new Date() },
    timing: createTiming(() => 0),
  });
  return { store, form };
}

describe('the form that is filled for the flows', () => {
  it('takes each of the 20 households, and saves what they answered in format 1', async () => {
    const { store, form } = await startOn(new PhoneFolder());
    for (let number = 0; number < 20; number += 1) {
      const household = givenHousehold(number);
      expect(await fillForm(form, household)).toBe('filled');
      await form.save();
      expect(form.state().stage).toBe('saved');
      const [saved] = await store.listRecords();
      const { bytes } = (await store.readRevision(saved?.id ?? '', 1)) ?? {};
      const content = JSON.parse(new TextDecoder().decode(bytes)) as RecordContent;
      expect(isFormatOne(content)).toBe(true);
      expect(content).toMatchObject({
        form_version: 1,
        consent: { notice_version: 1 },
        at_home: household.atHome,
        place: household.place,
        answers: household.answers,
      });
    }
    expect(await store.countWaiting()).toBe(20);
    expect((await store.verifyAllHashes()).wrong).toEqual([]);
  });

  it('says after a restart whether the unfinished form still holds that household', async () => {
    const phone = new PhoneFolder();
    expect(await fillForm((await startOn(phone)).form, givenHousehold(4))).toBe('filled');
    expect(await fillForm((await startOn(phone)).form, givenHousehold(4))).toBe('kept');
    expect(await fillForm((await startOn(phone)).form, givenHousehold(5))).toBe('other');
    const { store, form } = await startOn(phone);
    const [draft] = await store.listDrafts();
    await store.putAnswer(draft?.recordId ?? '', null, 'land', null);
    expect(givenHousehold(4).answers['land']).not.toBeNull();
    expect(await fillForm(form, givenHousehold(4))).toBe('other');
  });
});
