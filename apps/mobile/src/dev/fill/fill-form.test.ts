/** @jest-environment node */
import { appOn, lastSaved } from '@/services/collection/testing';
import { isFormatOne } from '@/services/record-store/testing-format';
import { PhoneFolder } from '@/storage/node/phone';

import { fillForm, givenHousehold } from './fill-form';

describe('the form that is filled for the flows', () => {
  it('takes each of the 20 households, and saves what they answered in format 1', async () => {
    const { store, flow: form } = await appOn(new PhoneFolder());
    for (let number = 0; number < 20; number += 1) {
      const household = givenHousehold(number);
      expect(await fillForm(form, household)).toBe('filled');
      await form.save();
      expect(form.state().stage).toBe('saved');
      const content = await lastSaved(store);
      expect(isFormatOne(content)).toBe(true);
      const [head] = content.persons;
      expect(content).toMatchObject({
        form_version: 1,
        consent: { notice_version: 1 },
        at_home: household.atHome,
        place: household.place,
        answers: { ...household.answers, respondent: head?.id },
      });
      expect(content.persons).toHaveLength(household.people.length);
      expect(head?.answers).toMatchObject({
        name: household.answers['head_name'],
        relation: 'head',
        lives_where: 'here',
        ...household.people[0],
      });
    }
    expect(await store.countWaiting()).toBe(20);
    expect((await store.verifyAllHashes()).wrong).toEqual([]);
  });

  it('says after a restart whether the unfinished form still holds that household', async () => {
    const phone = new PhoneFolder();
    const again = async (number: number) =>
      fillForm((await appOn(phone)).flow, givenHousehold(number));
    expect(await again(4)).toBe('filled');
    expect(await again(4)).toBe('kept');
    expect(await again(5)).toBe('other');
    const { store } = await appOn(phone);
    const [{ recordId, answers, persons } = { recordId: '', answers: {}, persons: [] }] =
      await store.listDrafts();
    /** One answer of this draft is gone: of the household, or of the head. */
    const without = (code: string) =>
      store.updateDraft(recordId, () => ({
        answers: { ...answers, ...(code in answers ? { [code]: null } : {}) },
        persons: persons.map((one) =>
          code in one.answers ? { ...one, answers: { ...one.answers, [code]: null } } : one,
        ),
      }));
    for (const lost of ['land', 'work', 'birth', 'name']) {
      await without(lost);
      expect(await again(4)).toBe('other');
    }
    await store.updateDraft(recordId, () => ({ answers, persons }));
    expect(await again(4)).toBe('kept');
  });
});
