/** @jest-environment node */
import { appOn, lastSaved, villageAt } from '@/services/collection/testing';
import { isFormatOne } from '@/services/record-store/testing-format';
import { PhoneFolder } from '@/storage/node/phone';

import { fillForm, givenFamily, givenHousehold, takeHeadAway } from './fill-form';

import five from '../../../../../tools/synthetic/family-of-five.json';
import sixteen from '../../../../../tools/synthetic/family-of-sixteen.json';

const family = (name: string) => {
  const one = givenFamily(name);
  if (one === null) throw new Error(name);
  return one;
};

/** An app whose list of places has the villages of the fixture. */
async function appWithVillages(phone: PhoneFolder) {
  const app = await appOn(phone);
  app.world.villages = Array.from({ length: 20 }, (_, number) =>
    villageAt(givenHousehold(number).place, number),
  );
  return app;
}

describe('the form that is filled for the flows', () => {
  it('takes each of the 20 households, and saves what they answered in format 1', async () => {
    const { store, flow: form, places } = await appWithVillages(new PhoneFolder());
    for (let number = 0; number < 20; number += 1) {
      const household = givenHousehold(number);
      expect(await fillForm(form, places, household)).toBe('filled');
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
    const again = async (number: number) => {
      const { flow, places } = await appWithVillages(phone);
      return fillForm(flow, places, givenHousehold(number));
    };
    expect(await again(4)).toBe('filled');
    expect(await again(4)).toBe('kept');
    expect(await again(5)).toBe('other');
    const { store } = await appOn(phone);
    const [draft] = await store.listDrafts();
    const { recordId = '', answers = {}, persons = [], place = null } = draft ?? {};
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
    // The same family in another village of the list is another household.
    const elsewhere = givenHousehold(19).place;
    expect(elsewhere.village_id).not.toBe(place?.village_id);
    await store.updateDraft(recordId, () => ({ answers, persons, place: elsewhere }));
    expect(await again(4)).toBe('other');
  });

  it('stops where the app asks whether the family is on the phone already', async () => {
    const { store, flow: form, places } = await appWithVillages(new PhoneFolder());
    await fillForm(form, places, givenHousehold(4));
    await form.save();
    expect(await fillForm(form, places, givenHousehold(4))).toBe('known');
    expect(form.state()).toMatchObject({ stage: 'duplicate', page: 'household', soft: [] });
    await form.discardDuplicate();
    // Another one that lives in the same way is asked about by nobody, also after a restart.
    expect(await fillForm(form, places, givenHousehold(24))).toBe('filled');
    await form.close();
    expect(await fillForm(form, places, givenHousehold(24))).toBe('kept');
    await form.save();
    expect(form.state().stage).toBe('saved');
    expect(await store.countWaiting()).toBe(2);
    expect((await lastSaved(store)).flags).toEqual([]);
  });

  it('takes a family of five, and saves what each of them answered', async () => {
    const { store, flow: form, places } = await appWithVillages(new PhoneFolder());
    expect(await fillForm(form, places, family('family-of-five'))).toBe('filled');
    expect(await fillForm(form, places, family('family-of-five'))).toBe('kept');
    await form.save();
    const { persons, answers, flags } = await lastSaved(store);
    expect(flags).toEqual([]);
    expect(answers).toMatchObject({ ...five.answers, respondent: persons[0]?.id });
    expect(persons.map((one) => one.answers)).toMatchObject(five.people);
    expect(givenFamily('no-such-family')).toBeNull();
  });

  it('goes past the page that says why the app asks for the location', async () => {
    const { flow: form, places, phoneLocation, world } = await appWithVillages(new PhoneFolder());
    world.rules = new Map();
    phoneLocation.isAsked = false;
    expect(await fillForm(form, places, givenHousehold(0))).toBe('filled');
    expect(phoneLocation.wanted[0]).toBe('ask');
  });

  it('stops at Household, where Next is still to be pressed', async () => {
    const { store, flow: form, places } = await appWithVillages(new PhoneFolder());
    await fillForm(form, places, givenHousehold(0));
    await form.save();
    expect(await fillForm(form, places, givenHousehold(0), { until: 'household' })).toBe('filled');
    expect(form.state()).toMatchObject({ stage: 'form', page: 'household', soft: [] });
    await form.next();
    expect(form.state().stage).toBe('duplicate');
    expect(await store.countWaiting()).toBe(1);
  });

  it('stops at the cards, with everybody on them', async () => {
    const { flow: form, places } = await appWithVillages(new PhoneFolder());
    const all = family('family-of-sixteen');
    expect(await fillForm(form, places, all, { until: 'members' })).toBe('filled');
    const { page, persons, soft } = form.state();
    expect([page, persons.length, soft]).toEqual(['members', sixteen.people.length, []]);
  });

  it('stops at any page before, with what was asked until there', async () => {
    const phone = new PhoneFolder();
    const five = family('family-of-five');
    const { store, flow: form, places } = await appWithVillages(phone);
    // The same form goes on from page to page, also where an answer was changed in between.
    for (const until of ['meeting', 'consent', 'place', 'household', 'members'] as const) {
      expect(await fillForm(form, places, five, { until })).toBe('filled');
      expect(form.state()).toMatchObject({ stage: 'form', page: until });
      if (until === 'household') form.answer('mobile', '029817329');
      await form.close();
      expect(await store.listDrafts()).toHaveLength(1);
    }
    expect(await fillForm(form, places, five)).toBe('filled');
    await form.close();
    // One that stands further on is not led back.
    expect(await fillForm(form, places, five, { until: 'household' })).toBe('other');
  });

  it('answers one question last, and the form opens there again', async () => {
    const five = family('family-of-five');
    // A line of Review leads to the page that asks, and the form opens at Review again.
    for (const [until, at, person, shown] of [
      ['household', 'head_name', undefined, 'household'],
      ['members', 'marital_status', 4, 'members'],
      ['review', 'ration_card', undefined, 'household'],
      ['review', 'education', 4, 'members'],
    ] as const) {
      const phone = new PhoneFolder();
      const { store, flow, places } = await appWithVillages(phone);
      expect(await fillForm(flow, places, five, { until, at })).toBe('filled');
      expect(flow.state()).toMatchObject({ page: shown, isChanging: until === 'review' });
      const [draft] = await store.listDrafts();
      const id = person === undefined ? null : (draft?.persons[person]?.id ?? 'nobody');
      expect(draft?.position).toEqual({ page: until, person: id, code: at });
    }
    const { flow, places } = await appWithVillages(new PhoneFolder());
    const asked = fillForm(flow, places, five, { at: 'no_such_question' });
    await expect(asked).rejects.toThrow(/question/);
  });

  it('begins a further form beside the unfinished ones', async () => {
    const { store, flow: form, places } = await appWithVillages(new PhoneFolder());
    for (const number of [0, 1, 2]) {
      const left = { until: 'household', isNew: number > 0 } as const;
      expect(await fillForm(form, places, givenHousehold(number), left)).toBe('filled');
      await form.close();
    }
    const names = (await store.listDrafts()).map(({ persons }) => persons[0]?.answers['name']);
    expect(names).toEqual([2, 1, 0].map((number) => givenHousehold(number).answers['head_name']));
  });

  it('leaves a family without a head, which Save refuses until there is one', async () => {
    const { store, flow: form, places } = await appWithVillages(new PhoneFolder());
    await fillForm(form, places, family('family-of-five'));
    await takeHeadAway(form, store);
    expect(form.state()).toMatchObject({ stage: 'form', page: 'review' });
    await form.save();
    const { page, problems, persons } = form.state();
    expect([page, problems.map(({ code }) => code)]).toEqual(['members', ['no_head']]);
    form.answer('relation', 'head', persons[0]?.id ?? null);
    await form.next();
    await form.save();
    expect(form.state().stage).toBe('saved');
    expect((await lastSaved(store)).persons).toHaveLength(5);
  });
});
