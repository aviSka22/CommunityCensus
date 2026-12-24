/** @jest-environment node */
import { forgetNumber } from '@/services/record-store/household-keys';
import { BINA, copyAsChange, openStoreOn } from '@/services/record-store/testing';
import type { Match, OnlineCheck } from '@/services/record-store/types';
import { failing, PhoneFolder } from '@/storage/node/phone';

import type { Page } from './pages';
import {
  appOn,
  familyOf,
  fillPage,
  fillUpTo,
  HERE,
  lastSaved,
  openNewest,
  quiet,
  THERE,
  type App,
  type Family,
} from './testing';

const FAMILY = familyOf(1);
const NUMBER = String(FAMILY.household['mobile']);
const NAME = String(FAMILY.household['head_name']);
/** The same people without what a household is known by. */
const saying = (household: Family['household']): Family => ({
  ...FAMILY,
  household: { ...FAMILY.household, ...household },
});
const OTHER = saying({ head_name: 'ಬೇರೆ ಹೆಸರು', mobile: '0000000001' });

async function saveOne(app: App, family = FAMILY): Promise<string> {
  await fillUpTo(app, 'review', family);
  await app.flow.save();
  expect(app.flow.state().stage).toBe('saved');
  await app.flow.close();
  return app.flow.state().saved?.reference ?? '';
}
/** Another form on this phone, whose household questions are answered, before Next. */
async function atHousehold(app: App, family = FAMILY) {
  await fillUpTo(app, 'household', family);
  fillPage(app.flow, family);
}
const draftsOf = async ({ store }: App) =>
  (await store.listDrafts()).map(({ recordId }) => recordId);
const standsAt = ({ flow }: App) => {
  const { stage, page } = flow.state();
  return [stage, page];
};

describe('a family that is on this phone already', () => {
  it.each([
    ['its mobile number', { head_name: 'ಬೇರೆ ಹೆಸರು' }, ['headName'], ['mobile_on_phone']],
    ['the name of its head', { mobile: '0000000001' }, ['mobile'], []],
    // The two look the same, and one has a joiner in it that nobody sees.
    [
      'that name typed otherwise',
      { mobile: '0000000001', head_name: `${NAME}\u200c` },
      ['mobile'],
      [],
    ],
    ['both', {}, [], ['mobile_on_phone']],
  ])('is shown on Next by %s, and is asked about once', async (_by, other, differs, flags) => {
    const app = await appOn(new PhoneFolder());
    const { flow, store } = app;
    await saveOne(app);
    const [first] = await store.listRecords();
    await atHousehold(app, saying(other));
    await flow.next();
    expect(standsAt(app)).toEqual(['duplicate', 'household']);
    expect(flow.state().alike).toEqual({
      onPhone: [
        {
          ...{ id: first?.id, isDraft: false, reference: first?.reference, at: first?.lastSavedAt },
          ...{ headName: NAME, mobile: NUMBER, village: HERE.names, differs },
        },
      ],
      ...{ counted: null, canDiscard: true },
    });

    await flow.passDuplicate();
    expect(standsAt(app)).toEqual(['form', 'members']);
    await fillUpTo(app, 'review', saying(other));
    await flow.save();
    expect(flow.state().stage).toBe('saved');
    expect((await lastSaved(store)).flags).toEqual(flags);
  });

  it('is known by the name of its head where its details are gone, and its number is no difference', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, store } = app;
    await saveOne(app);
    const [first] = await store.listRecords();
    await store.checkin.write((transaction) => forgetNumber(transaction, first?.id ?? ''));
    await atHousehold(app);
    await flow.next();
    expect(flow.state().alike?.onPhone).toMatchObject([
      { id: first?.id, isDraft: false, headName: NAME, mobile: null, differs: [] },
    ]);
    await flow.passDuplicate();
    await fillUpTo(app, 'review');
    await flow.save();
    // Whether the number is counted already, only the server can say of this one.
    expect((await lastSaved(store)).flags).toEqual([]);
  });

  it('is looked for within the time of the step, and the page that asks is timed as none', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, store } = app;
    await saveOne(app);
    await atHousehold(app);
    const did: string[] = [];
    const look = store.phoneMatches;
    jest.spyOn(flow.timing, 'begin').mockImplementation((mark) => void did.push(mark));
    jest.spyOn(flow.timing, 'forget').mockImplementation(() => void did.push('forgotten'));
    jest.spyOn(store, 'phoneMatches').mockImplementation((draft) => {
      did.push('looked');
      return look(draft);
    });
    await flow.next();
    expect(did.splice(0)).toEqual(['step', 'looked', 'forgotten']);
    await flow.passDuplicate();
    expect(did).toEqual(['step']);
  });

  it('is shown where it is still a draft, in another village', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, store } = app;
    const { recordId, createdAt } = await store.createDraft(1, 'meeting');
    await store.putAnswer(recordId, null, 'mobile', NUMBER);
    await flow.startNew();
    while (flow.state().page !== 'household') {
      fillPage(flow, FAMILY);
      await flow.next();
    }
    fillPage(flow, FAMILY);
    await flow.next();
    expect(flow.state().alike?.onPhone).toEqual([
      {
        ...{ id: recordId, isDraft: true, reference: null, at: createdAt },
        ...{ headName: null, mobile: NUMBER, village: null, differs: ['headName', 'village'] },
      },
    ]);
  });

  it('is not asked about where nothing is alike', async () => {
    const app = await appOn(new PhoneFolder());
    await saveOne(app);
    await atHousehold(app, OTHER);
    await app.flow.next();
    expect(standsAt(app)).toEqual(['form', 'members']);
    expect(app.flow.state().alike).toBeNull();
  });

  it('is asked about again after Back, and when what is alike has changed', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow } = app;
    await saveOne(app);
    await saveOne(app, OTHER);
    await atHousehold(app);
    const before = flow.state();
    await flow.next();
    flow.back();
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'household', alike: null });
    expect(flow.state().answers).toBe(before.answers);
    await flow.next();
    expect(standsAt(app)).toEqual(['duplicate', 'household']);
    await flow.passDuplicate();

    // It stands as it was: nobody asks again, not where the number goes and comes back either.
    flow.back();
    await quiet();
    flow.answer('mobile', '0000000002');
    flow.answer('mobile', NUMBER);
    await flow.next();
    expect(standsAt(app)).toEqual(['form', 'members']);
    flow.back();
    await quiet();
    flow.answer('mobile', '0000000001');
    await flow.next();
    expect(standsAt(app)).toEqual(['duplicate', 'household']);
    expect(flow.state().alike?.onPhone).toHaveLength(2);
    await flow.passDuplicate();
    await fillUpTo(app, 'review');
    await flow.save();
    expect(flow.state()).toMatchObject({ stage: 'saved', soft: [] });
    expect((await lastSaved(app.store)).flags).toEqual(['mobile_on_phone']);
  });

  it('is asked about for each number once, and not because of what was passed in another form', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow } = app;
    await saveOne(app);
    await saveOne(app, OTHER);
    const nextWith = async (household: Family['household']) => {
      if (flow.state().page === 'members') flow.back();
      await quiet();
      for (const [question, answer] of Object.entries(household)) flow.answer(question, answer);
      await flow.next();
      const [stage] = standsAt(app);
      await flow.passDuplicate();
      expect(standsAt(app)).toEqual(['form', 'members']);
      return stage;
    };
    await atHousehold(app);
    // By the name of its head alone, and then by its number too: that is another question.
    expect(await nextWith({ mobile: '0000000002' })).toBe('duplicate');
    expect(await nextWith({ mobile: NUMBER })).toBe('duplicate');
    expect(await nextWith({ mobile: '0000000002' })).toBe('form');
    await flow.close();
    await flow.start();
    const [draft] = await draftsOf(app);
    await flow.discard(draft ?? '');

    await atHousehold(app, OTHER);
    expect(await nextWith({})).toBe('duplicate');
    expect(await nextWith({ head_name: NAME, mobile: '0000000002' })).toBe('duplicate');
  });

  it('is asked about at Save where the form was opened again at Review', async () => {
    const phone = new PhoneFolder();
    const before = await appOn(phone);
    await saveOne(before);
    await atHousehold(before);
    await before.flow.next();
    await before.flow.passDuplicate();
    await fillUpTo(before, 'review');
    await before.flow.close();

    const app = await appOn(phone.twin());
    const { flow, store } = app;
    await openNewest(flow);
    await flow.save();
    expect(standsAt(app)).toEqual(['duplicate', 'review']);
    flow.back();
    expect(standsAt(app)).toEqual(['form', 'review']);
    await flow.save();
    await flow.passDuplicate();
    expect(flow.state().stage).toBe('saved');
    expect(await store.listRecords()).toHaveLength(2);
    expect((await lastSaved(store)).flags).toEqual(['mobile_on_phone']);
  });

  it('is looked for once: Save looks only for what Next has not looked for', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, store } = app;
    await saveOne(app, OTHER);
    const look = jest.spyOn(store, 'phoneMatches');
    await fillUpTo(app, 'review');
    expect(look).toHaveBeenCalledTimes(1);
    // The number is changed, and the page is left by Back: nobody has looked for this one.
    flow.change('household', 'mobile');
    flow.answer('mobile', '0000000001');
    flow.back();
    await quiet();
    expect(standsAt(app)).toEqual(['form', 'review']);
    expect(look).toHaveBeenCalledTimes(1);
    await flow.save();
    expect(standsAt(app)).toEqual(['duplicate', 'review']);
    await flow.passDuplicate();
    expect(flow.state().stage).toBe('saved');
    expect(look).toHaveBeenCalledTimes(2);
    expect((await lastSaved(store)).flags).toEqual(['mobile_on_phone']);
  });

  it('is looked for anew in the next form', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, store } = app;
    await fillUpTo(app, 'review');
    await flow.close();
    const [draft] = await draftsOf(app);
    // The same family again. What was found for it then is the household that is opened now.
    await flow.startNew();
    await fillUpTo(app, 'review');
    await flow.save();
    const [saved] = await store.listRecords();
    await flow.close();
    await flow.start();
    await flow.resume(draft ?? '');
    await flow.save();
    expect(standsAt(app)).toEqual(['duplicate', 'review']);
    expect(flow.state().alike?.onPhone?.map(({ id }) => id)).toEqual([saved?.id]);
  });

  it('is looked for by Save where nobody has, and a sign-in then leaves the household unfinished', async () => {
    const phone = new PhoneFolder();
    const before = await appOn(phone);
    await fillUpTo(before, 'review');
    await before.flow.close();
    const { flow, store, world } = await appOn(phone.twin());
    await openNewest(flow);
    const stood = await store.listDrafts();
    const saving = flow.save();
    world.store = null;
    flow.followMember();
    await saving;
    expect(flow.state()).toMatchObject({ stage: 'closed', answers: {} });
    expect(await store.listRecords()).toEqual([]);
    expect(await store.listDrafts()).toEqual(stood);
  });

  it.each([
    // A form that is saved is closed, and stands at its beginning.
    ['another tap on Save', ({ flow }: App) => flow.save(), ['saved', 'meeting'], 2],
    [
      'a tap on one of the answers',
      ({ flow }: App) => Promise.resolve(flow.change('household', 'mobile')),
      ['form', 'household'],
      1,
    ],
  ])('is looked for by Save, and %s meanwhile saves nothing twice', async (_, taps, at, count) => {
    const phone = new PhoneFolder();
    const before = await appOn(phone);
    await saveOne(before, OTHER);
    await fillUpTo(before, 'review');
    await before.flow.close();
    const app = await appOn(phone.twin());
    await openNewest(app.flow);
    await Promise.all([app.flow.save(), taps(app)]);
    await quiet();
    expect(standsAt(app)).toEqual(at);
    expect(app.flow.state().trouble).toBeNull();
    expect(await app.store.listRecords()).toHaveLength(count);
  });

  it('is asked about in the next form too, whatever was passed in the one before', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow } = app;
    await saveOne(app);
    await atHousehold(app);
    await flow.next();
    await flow.passDuplicate();
    await flow.close();
    // That form goes, so that nothing is alike but the household that was passed there.
    await flow.start();
    const [draft] = await draftsOf(app);
    await flow.discard(draft ?? '');
    await atHousehold(app);
    await flow.next();
    expect(standsAt(app)).toEqual(['duplicate', 'household']);
    expect(flow.state().alike?.onPhone).toHaveLength(1);
  });

  it('leads back to Review where the number was changed from there', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow } = app;
    await saveOne(app);
    await fillUpTo(app, 'review', OTHER);
    flow.change('household', 'mobile');
    flow.answer('mobile', NUMBER);
    await flow.next();
    expect(standsAt(app)).toEqual(['duplicate', 'household']);
    await flow.passDuplicate();
    expect(standsAt(app)).toEqual(['form', 'review']);
  });

  it('is asked about again after a restart, and the form then opens where it stood', async () => {
    const phone = new PhoneFolder();
    const before = await appOn(phone);
    await saveOne(before);
    await atHousehold(before);
    await before.flow.next();
    await quiet();
    const app = await appOn(phone.twin());
    await openNewest(app.flow);
    expect(standsAt(app)).toEqual(['form', 'household']);
    expect(app.flow.state().answers['mobile']).toBe(NUMBER);
    await app.flow.next();
    expect(standsAt(app)).toEqual(['duplicate', 'household']);
  });
});

describe('the same family', () => {
  /** A form that stands at the page, beside another one with the same number. */
  async function asked(isDraft: boolean, phone = new PhoneFolder()) {
    const app = await appOn(phone);
    if (isDraft) {
      await atHousehold(app);
      await app.flow.close();
      await app.flow.startNew();
      while (app.flow.state().page !== 'household') {
        fillPage(app.flow, FAMILY);
        await app.flow.next();
      }
      fillPage(app.flow, FAMILY);
    } else {
      await saveOne(app);
      await atHousehold(app);
    }
    await app.flow.next();
    expect(app.flow.state().stage).toBe('duplicate');
    return app;
  }

  it('leaves the phone as it was before this form, and leads Home', async () => {
    const app = await asked(false);
    await app.flow.discardDuplicate();
    expect(app.flow.state()).toMatchObject({ stage: 'closed', answers: {}, alike: null });
    expect(await draftsOf(app)).toEqual([]);
    expect(await app.store.listRecords()).toHaveLength(1);
  });

  it('leads to the draft that was begun before, where it is one', async () => {
    const app = await asked(true);
    const [first] = await draftsOf(app);
    const [other] = app.flow.state().alike?.onPhone ?? [];
    await app.flow.discardDuplicate();
    expect(app.flow.state().stage).toBe('choose');
    expect(app.flow.state().drafts.map(({ id }) => id)).toEqual([other?.id]);
    expect(await draftsOf(app)).toHaveLength(1);
    expect([first, (await draftsOf(app))[0]]).toContain(other?.id);
    await app.flow.resume(other?.id ?? '');
    expect(app.flow.state()).toMatchObject({ stage: 'form', page: 'household' });
  });

  it('keeps the form where it cannot be taken off the phone, until it can', async () => {
    const phone = new PhoneFolder();
    const app = await asked(false, phone);
    const { flow } = app;
    phone.fault = failing(/DELETE FROM draft/, 13);
    await flow.discardDuplicate();
    expect(flow.state()).toMatchObject({
      ...{ stage: 'duplicate', trouble: { at: 'discard', isFull: true } },
    });
    flow.back();
    expect(flow.state()).toMatchObject({ stage: 'duplicate', trouble: null });
    expect(flow.state().alike?.onPhone).toHaveLength(1);
    await flow.discardDuplicate();
    phone.fault = () => undefined;
    await flow.tryAgain();
    expect(flow.state().stage).toBe('closed');
    expect(await draftsOf(app)).toEqual([]);
  });

  it('is nothing that can be said of the change of a saved household', async () => {
    const phone = new PhoneFolder();
    const before = await appOn(phone);
    await saveOne(before);
    await saveOne(before);
    const [first, second] = await before.store.listRecords();
    await fillUpTo(before, 'review');
    await before.flow.close();
    const [draft] = await draftsOf(before);
    const { member } = await openStoreOn(phone);
    await copyAsChange(member, first?.id ?? '');
    await before.store.discardDraft(draft ?? '');

    const app = await appOn(phone);
    const { flow, store } = app;
    await flow.start();
    await flow.resume(first?.id ?? '');
    await flow.save();
    // It is alike to the second one, and not to itself.
    expect(flow.state()).toMatchObject({ stage: 'duplicate', alike: { canDiscard: false } });
    expect(flow.state().alike?.onPhone?.map(({ id }) => id)).toEqual([second?.id]);
    await flow.discardDuplicate();
    expect(flow.state()).toMatchObject({ stage: 'duplicate', trouble: null });
    expect((await store.listDrafts()).map(({ baseRev }) => baseRev)).toEqual([1]);
  });
});

/** What comes back only when the test lets it go. */
function held<T>() {
  let letGo = (_value: T): void => undefined;
  const promise = new Promise<T>((resolve) => (letGo = resolve));
  return { promise, letGo };
}

it('cannot be passed at Save before the page says whom it has found', async () => {
  const phone = new PhoneFolder();
  const before = await appOn(phone);
  await saveOne(before);
  await fillUpTo(before, 'review');
  await before.flow.close();
  const app = await appOn(phone.twin());
  const { flow, store, places } = app;
  await openNewest(flow);
  const village = held<null>();
  jest.spyOn(places, 'get').mockReturnValueOnce(village.promise);
  const saving = flow.save();
  await quiet();
  expect(flow.state()).toMatchObject({ stage: 'duplicate', alike: null });
  await flow.passDuplicate();
  expect(standsAt(app)).toEqual(['duplicate', 'review']);
  expect(await store.listRecords()).toHaveLength(1);
  village.letGo(null);
  await saving;
  expect(flow.state().alike?.onPhone).toHaveLength(1);
  await flow.passDuplicate();
  expect(flow.state().stage).toBe('saved');
});

describe('whoever signs in next', () => {
  /** Bina signs in while Anna's form still waits for something. */
  async function binaComes({ flow, world }: App, phone: PhoneFolder) {
    const { store } = await openStoreOn(phone, BINA);
    world.store = store;
    flow.followMember();
    return store;
  }

  it('is shown no household of the member before, however late it is found', async () => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    const { flow, places } = app;
    await saveOne(app);
    await atHousehold(app);
    // It is found, and only the name of its village is still to come.
    const village = held<null>();
    jest.spyOn(places, 'get').mockReturnValueOnce(village.promise);
    void flow.next();
    await quiet();
    expect(flow.state()).toMatchObject({ stage: 'duplicate', alike: null });

    const binas = await binaComes(app, phone);
    await saveOne(app);
    const [hers] = await binas.listRecords();
    await atHousehold(app);
    await flow.next();
    const { alike } = flow.state();
    expect(alike?.onPhone?.map(({ id }) => id)).toEqual([hers?.id]);
    village.letGo(null);
    await quiet();
    expect(flow.state().alike).toBe(alike);
  });

  it('is asked nothing because of a look that the member before has begun', async () => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    const { flow, store } = app;
    await saveOne(app);
    const matches = await store.phoneMatches({
      ...{ answers: FAMILY.household, persons: [], recordId: 'none', place: null },
    });
    expect(matches).toHaveLength(1);
    await atHousehold(app);
    const look = held<readonly Match[]>();
    jest.spyOn(store, 'phoneMatches').mockReturnValueOnce(look.promise);
    void flow.next();
    await quiet();
    await binaComes(app, phone);
    await atHousehold(app);
    look.letGo(matches);
    await quiet();
    expect(standsAt(app)).toEqual(['form', 'household']);
  });

  it('keeps the own form where that of the member before is still being discarded', async () => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    const { flow, store } = app;
    await saveOne(app);
    await atHousehold(app);
    await flow.next();
    expect(standsAt(app)).toEqual(['duplicate', 'household']);
    const discard = store.discardDraft.bind(store);
    const last = held<void>();
    jest.spyOn(store, 'discardDraft').mockImplementationOnce(async (draftId) => {
      await last.promise;
      return discard(draftId);
    });
    const discarding = flow.discardDuplicate();
    await binaComes(app, phone);
    await atHousehold(app);
    last.letGo();
    await discarding;
    expect(standsAt(app)).toEqual(['form', 'household']);
    expect(await store.listDrafts()).toEqual([]);
  });
});

it('a phone that cannot look at its households says so once, and the form goes on', async () => {
  const phone = new PhoneFolder();
  const app = await appOn(phone);
  const { flow, store } = app;
  await saveOne(app);
  await atHousehold(app);
  phone.fault = failing(/household_key AS other/);
  await flow.next();
  expect(flow.state()).toMatchObject({
    ...{ stage: 'duplicate', trouble: null },
    alike: { onPhone: null, counted: null },
  });
  await flow.passDuplicate();
  expect(standsAt(app)).toEqual(['form', 'members']);
  await fillUpTo(app, 'review');
  await flow.save();
  expect(flow.state().stage).toBe('saved');
  // Nobody has seen another household with this number, so none is flagged.
  expect((await lastSaved(store)).flags).toEqual([]);
});

it('a phone that can look again by the time of Save does so then', async () => {
  const phone = new PhoneFolder();
  const app = await appOn(phone);
  const { flow } = app;
  await saveOne(app);
  await atHousehold(app);
  phone.fault = failing(/household_key AS other/);
  await flow.next();
  await flow.passDuplicate();
  phone.fault = () => undefined;
  await fillUpTo(app, 'review');
  await flow.save();
  expect(standsAt(app)).toEqual(['duplicate', 'review']);
  expect(flow.state().alike?.onPhone).toHaveLength(1);
});

it('while the page is written away, the member sees why it stays', async () => {
  const phone = new PhoneFolder();
  const app = await appOn(phone);
  const { flow } = app;
  await saveOne(app);
  await atHousehold(app);
  await flow.next();
  phone.fault = failing(/UPDATE draft/, 13);
  await flow.passDuplicate();
  expect(flow.state()).toMatchObject({ trouble: { at: 'answer', isFull: true } });
  phone.fault = () => undefined;
  await flow.tryAgain();
  expect(flow.state()).toMatchObject({ stage: 'form', page: 'members', trouble: null });
});

describe('the server', () => {
  const TODAY = '2027-03-08';
  const YES: OnlineCheck = {
    ...{ mobile: NUMBER, counted: true, date: '2027-02-27', day: TODAY },
    taluk: { id: '00000009-0000-4000-8000-000000000002', names: { en: 'Far', kn: 'ದೂರ' } },
  };
  const NO: OnlineCheck = { ...YES, counted: false, taluk: null, date: null };
  /** An app whose server says this of every number, and what it was asked. */
  async function asking(answer: OnlineCheck | null, phone = new PhoneFolder()) {
    const app = await appOn(phone);
    const asked: string[] = [];
    app.world.askOnline = (mobile) => {
      asked.push(mobile);
      return Promise.resolve(answer && { ...answer, mobile });
    };
    return { ...app, asked };
  }
  const NOTHING_HERE = { onPhone: [], canDiscard: true };

  it('is asked when the number is typed, and its yes stands on the page with taluk and date', async () => {
    const app = await asking(YES);
    const { flow, store, asked } = app;
    await atHousehold(app);
    expect(asked).toEqual([]);
    flow.leaveField('mobile');
    await quiet();
    expect(asked).toEqual([NUMBER]);
    expect(flow.state().onlineCheck).toEqual(YES);
    expect((await store.listDrafts())[0]?.onlineCheck).toEqual(YES);

    await flow.next();
    expect(asked).toEqual([NUMBER]);
    expect(flow.state()).toMatchObject({
      stage: 'duplicate',
      alike: {
        ...NOTHING_HERE,
        counted: { taluk: { en: 'Far', kn: 'ದೂರ' }, date: '2027-02-27' },
      },
    });
    await flow.passDuplicate();
    await fillUpTo(app, 'review');
    await flow.save();
    expect(flow.state().stage).toBe('saved');
    // The flag says that a household of this phone has the number, and none has.
    expect((await lastSaved(store)).flags).toEqual([]);
    expect(asked).toEqual([NUMBER]);
  });

  it('is asked about each number, and the member about each that it knows', async () => {
    const app = await asking(YES);
    const { flow, asked } = app;
    await atHousehold(app);
    for (const mobile of [NUMBER, '0000000002']) {
      flow.answer('mobile', mobile);
      await flow.next();
      expect(standsAt(app)).toEqual(['duplicate', 'household']);
      await flow.passDuplicate();
      expect(standsAt(app)).toEqual(['form', 'members']);
      flow.back();
      await quiet();
    }
    expect(asked).toEqual([NUMBER, '0000000002']);
  });

  it.each([
    ['the list on the phone names', THERE.taluk?.id ?? '', THERE.taluk?.names],
    ['nobody can name', '00000009-0000-4000-8000-000000000002', null],
  ])('may know a taluk that %s', async (_who, id, names) => {
    const app = await asking({ ...YES, taluk: { id, names: null } });
    await atHousehold(app);
    await app.flow.next();
    expect(app.flow.state().alike).toEqual({
      ...NOTHING_HERE,
      counted: { taluk: names, date: '2027-02-27' },
    });
  });

  it('and the phone are heard also where the list of places cannot be opened any more', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, world } = app;
    await saveOne(app);
    const taluk = { id: THERE.taluk?.id ?? '', names: null };
    world.askOnline = (mobile) => Promise.resolve({ ...YES, mobile, taluk });
    await atHousehold(app);
    world.villages = null;
    await flow.next();
    expect(flow.state().alike).toMatchObject({
      onPhone: [{ headName: NAME, mobile: NUMBER, village: null }],
      counted: { taluk: null, date: '2027-02-27' },
    });
    await flow.passDuplicate();
    expect(standsAt(app)).toEqual(['form', 'members']);
  });

  it('says nothing in the form that is open when its answer to another one comes', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, world } = app;
    let answer = () => undefined as void;
    world.askOnline = (mobile) =>
      new Promise((resolve) => {
        answer = () => resolve({ ...YES, mobile });
      });
    await atHousehold(app);
    flow.leaveField('mobile');
    await flow.close();
    await flow.startNew();
    answer();
    await quiet();
    expect(flow.state()).toMatchObject({ stage: 'form', onlineCheck: null });
  });

  it('is not asked about a number that is not whole, about an own one of a person, or twice', async () => {
    const app = await asking(NO);
    const { flow, asked } = app;
    await atHousehold(app);
    for (const typed of ['', '01234', '012345678', '01234567890', 'abcdefghij']) {
      flow.answer('mobile', typed);
      flow.leaveField('mobile');
    }
    await quiet();
    expect(asked).toEqual([]);
    flow.answer('mobile', NUMBER);
    flow.leaveField('mobile');
    flow.leaveField('mobile');
    flow.leaveField('head_name');
    await quiet();
    flow.leaveField('mobile');
    await flow.next();
    expect(asked).toEqual([NUMBER]);
    expect(standsAt(app)).toEqual(['form', 'members']);
    const [head] = flow.state().persons;
    flow.answer('own_mobile', '0123456789', head?.id);
    flow.leaveField('own_mobile', head?.id);
    flow.leaveField('mobile', head?.id);
    await quiet();
    expect(asked).toEqual([NUMBER]);
  });

  it('is asked at Next where the field was not left, and waited for', async () => {
    const app = await asking(YES);
    const { flow, world } = app;
    let answer: (said: OnlineCheck | null) => void = () => undefined;
    world.askOnline = () => new Promise((give) => (answer = give));
    await atHousehold(app);
    const going = flow.next();
    await quiet();
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'household', isAsking: true });
    // Tapped again, it is still one thing.
    const again = flow.next();
    answer(YES);
    await Promise.all([going, again]);
    expect(flow.state()).toMatchObject({ stage: 'duplicate', isAsking: false });
  });

  it('keeps nobody who goes back, and does not lead on by itself afterwards', async () => {
    const app = await asking(YES);
    const { flow, world } = app;
    let answer: (said: OnlineCheck | null) => void = () => undefined;
    world.askOnline = () => new Promise((give) => (answer = give));
    await atHousehold(app);
    const going = flow.next();
    await quiet();
    flow.back();
    await quiet();
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'place', isAsking: false });
    await flow.next();
    expect(flow.state()).toMatchObject({ page: 'household', isAsking: false });
    answer(YES);
    await going;
    expect(standsAt(app)).toEqual(['form', 'household']);
    // What it said is not lost.
    await flow.next();
    expect(flow.state()).toMatchObject({ stage: 'duplicate', alike: { counted: {} } });
  });

  it('that does not answer stops nobody, and nobody waits for it twice', async () => {
    const app = await asking(null);
    const { flow, asked, store } = app;
    await atHousehold(app);
    flow.leaveField('mobile');
    await flow.next();
    expect(standsAt(app)).toEqual(['form', 'members']);
    expect(flow.state()).toMatchObject({ onlineCheck: null, trouble: null });
    expect((await store.listDrafts())[0]?.onlineCheck).toBeNull();
    flow.back();
    await quiet();
    await flow.next();
    expect(asked).toEqual([NUMBER]);
    // Once more when the number is typed again.
    flow.back();
    await quiet();
    flow.leaveField('mobile');
    expect(asked).toEqual([NUMBER, NUMBER]);
  });

  it('has said nothing of the number that stands there now where it speaks of the one before', async () => {
    const app = await asking(YES);
    const { flow, world } = app;
    const answers = new Map<string, (said: OnlineCheck | null) => void>();
    world.askOnline = (mobile) => new Promise((give) => answers.set(mobile, give));
    await atHousehold(app);
    flow.leaveField('mobile');
    flow.answer('mobile', '0000000003');
    flow.leaveField('mobile');
    answers.get(NUMBER)?.(YES);
    await quiet();
    expect(flow.state().onlineCheck).toBeNull();
    answers.get('0000000003')?.({ ...NO, mobile: '0000000003' });
    await flow.next();
    expect(standsAt(app)).toEqual(['form', 'members']);
    // One that was changed after its answer is another one too.
    flow.back();
    await quiet();
    world.askOnline = () => Promise.resolve(YES);
    flow.answer('mobile', NUMBER);
    flow.leaveField('mobile');
    await quiet();
    flow.answer('mobile', '0000000003');
    world.askOnline = () => Promise.resolve(null);
    await flow.next();
    expect(standsAt(app)).toEqual(['form', 'members']);
  });

  it('is asked again about an unfinished household on another day, not on the same one', async () => {
    const phone = new PhoneFolder();
    const before = await asking(NO, phone);
    await atHousehold(before);
    before.flow.leaveField('mobile');
    await quiet();
    await before.flow.close();

    const sameDay = await asking(YES, phone.twin());
    await openNewest(sameDay.flow);
    expect(sameDay.flow.state().onlineCheck).toEqual(NO);
    await sameDay.flow.next();
    expect([sameDay.asked, standsAt(sameDay)]).toEqual([[], ['form', 'members']]);

    const nextDay = await asking(YES, phone.twin());
    nextDay.world.now = new Date('2027-03-08T18:30:00Z');
    await openNewest(nextDay.flow);
    await nextDay.flow.next();
    expect([nextDay.asked, standsAt(nextDay)]).toEqual([[NUMBER], ['duplicate', 'household']]);
  });

  it('is no trouble of the member where its answer cannot be kept', async () => {
    const phone = new PhoneFolder();
    const app = await asking(YES, phone);
    await atHousehold(app);
    await quiet();
    phone.fault = failing(/online_check/, 13);
    app.flow.leaveField('mobile');
    await quiet();
    phone.fault = () => undefined;
    expect(app.flow.state()).toMatchObject({ onlineCheck: YES, trouble: null });
    await app.flow.next();
    expect(app.flow.state().stage).toBe('duplicate');
  });

  it('is not asked about the change of a saved household, whose number it has', async () => {
    const phone = new PhoneFolder();
    const before = await asking(null, phone);
    await fillUpTo(before, 'review');
    await before.flow.close();
    const { member } = await openStoreOn(phone);
    const id = 'c0c0c0c0-0000-4000-8000-000000000001';
    await copyAsChange(member, id);
    const app = await asking(YES, phone);
    await app.flow.start();
    await app.flow.resume(id);
    app.flow.change('household', 'mobile');
    app.flow.answer('mobile', '0000000004');
    app.flow.leaveField('mobile');
    await app.flow.next();
    expect(app.asked).toEqual([]);
  });
});

it('nobody who has signed in since is asked about the family of the member before', async () => {
  const phone = new PhoneFolder();
  const app = await appOn(phone);
  const { flow, world } = app;
  await saveOne(app);
  await atHousehold(app);
  const going = flow.next();
  world.store = null;
  flow.followMember();
  await going;
  await quiet();
  expect(flow.state()).toMatchObject({ stage: 'closed', alike: null, answers: {} });
  await flow.passDuplicate();
  await flow.discardDuplicate();
  expect(flow.state().stage).toBe('closed');
});

it('the pages up to the household questions ask nobody', async () => {
  const app = await appOn(new PhoneFolder());
  await saveOne(app);
  const pages: Page[] = [];
  await openNewest(app.flow);
  while (app.flow.state().page !== 'household') {
    pages.push(app.flow.state().page);
    fillPage(app.flow, FAMILY);
    await app.flow.next();
    expect(app.flow.state().stage).toBe('form');
  }
  expect(pages).toEqual(['meeting', 'consent', 'place']);
});
