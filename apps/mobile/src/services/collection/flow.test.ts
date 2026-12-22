/** @jest-environment node */
import { VERSION_1, VERSION_2 } from '@/services/form-engine/testing';
import { BINA } from '@/services/record-store/testing';
import { isFormatOne } from '@/services/record-store/testing-format';
import { RecordStoreError, type RecordStore } from '@/services/record-store/store';
import { PhoneFolder } from '@/storage/node/phone';
import { StorageError } from '@/storage/ports';

import { LOW_SPACE_BYTES, TYPING_PAUSE_MS } from './flow';
import type { Page } from './pages';
import {
  appOn,
  familyOf,
  fillPage,
  fillUpTo,
  HERE,
  lastSaved,
  problemsOf,
  quiet,
  THERE,
  type App,
} from './testing';

const FAMILY = familyOf(5);
const { head_name: HEAD, mobile: MOBILE } = FAMILY.household;

const WRITING = /: (INSERT|UPDATE|DELETE)/;
/** The phone answers every write with this. */
const failing = (code: number) => (step: string) => {
  if (WRITING.test(step)) throw new StorageError(code);
};
const FULL = 13;
const BROKEN = 10;

describe('a household from the first question to the tick', () => {
  it('is saved with everything that was answered, on form 1 and notice 1', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, store } = app;
    await fillUpTo(app, 'review');
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'review', problems: [] });
    flow.change('household', 'land');
    flow.answer('land', 'upto_2_acres');
    await flow.next();
    const ids = flow.state().persons.map(({ id }) => id);
    await flow.save();

    const saved = { reference: 'K7FM-0001', ownCount: 1 };
    expect(flow.state()).toMatchObject({ stage: 'saved', saved, persons: [], definition: null });
    expect(flow.state().answers).toEqual({});
    expect(await store.listDrafts()).toEqual([]);
    const content = await lastSaved(store);
    expect(isFormatOne(content)).toBe(true);
    expect(content).toMatchObject({
      form_version: 1,
      consent: { at: '2027-03-08T05:46:03Z', notice_version: 1 },
      place: HERE,
      flags: [],
      location: { reason: 'rule_off' },
      at_home: 'yes',
    });
    // Asked and not answered is null; what was not asked is not there at all.
    expect(content.answers).toEqual({
      ...FAMILY.household,
      consent_count: 'yes',
      consent_contact: 'no',
      income_band: null,
      house_ownership: null,
      house_type: null,
      land: 'upto_2_acres',
      respondent: ids[0],
    });
    const [head, spouse, daughter, son, mother] = FAMILY.people;
    const more = { lives_where: 'here', own_mobile: null };
    expect(content.persons).toEqual(
      [
        { ...more, ...head, name: HEAD, relation: 'head' },
        { ...more, ...spouse },
        { ...more, ...daughter, gender: 'female' },
        { ...more, ...son, gender: 'male' },
        { ...more, ...mother, gender: 'female' },
      ].map((answers, at) => ({ id: ids[at], answers })),
    );
  });

  it('holds the name of another sub-community only while Other is chosen', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, store } = app;
    const isMissing = [['sub_community_other', null, 'mandatory_missing']];
    await fillUpTo(app, 'review');
    flow.change('household', 'sub_community');
    flow.answer('sub_community', 'other');
    await flow.next();
    expect(problemsOf(flow)).toEqual(isMissing);
    flow.answer('sub_community_other', '   ');
    await flow.next();
    expect(problemsOf(flow)).toEqual(isMissing);
    flow.answer('sub_community_other', '  Sample  name ');
    await flow.next();
    await flow.save();
    expect((await lastSaved(store)).answers).toMatchObject({ sub_community_other: 'Sample name' });

    await fillUpTo(app, 'review');
    flow.change('household', 'sub_community');
    flow.answer('sub_community', 'other');
    flow.answer('sub_community_other', 'Sample');
    flow.answer('sub_community', 'sc01');
    await flow.next();
    await flow.save();
    expect((await lastSaved(store)).answers).not.toHaveProperty('sub_community_other');
  });

  it('keeps what is typed as it is typed, and saves it as NFC without spare spaces', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, store } = app;
    await fillUpTo(app, 'review');
    flow.change('household', 'head_name');
    // KO, written as its parts: what some keyboards send.
    const typed = ' \u0C95\u0CC6\u0CC2\u0CD5\u0CB2\u0CBE\u0CB0  ';
    flow.answer('head_name', typed);
    expect(flow.state().answers['head_name']).toBe(typed);
    await flow.next();
    expect(flow.state().answers['head_name']).toBe(typed);
    await flow.save();
    const { answers, persons } = await lastSaved(store);
    const saved = '\u0C95\u0CCB\u0CB2\u0CBE\u0CB0';
    expect([answers['head_name'], persons[0]?.answers['name']]).toEqual([saved, saved]);
    expect((await store.listRecords())[0]?.headName).toBe(saved);
  });

  it('is one record after two taps on Save', async () => {
    const app = await appOn(new PhoneFolder());
    const save = jest.spyOn(app.store, 'save');
    for (let time = 1; time <= 20; time += 1) {
      await fillUpTo(app, 'review', familyOf(1));
      await Promise.all([app.flow.save(), app.flow.save()]);
      const reference = `K7FM-${String(time).padStart(4, '0')}`;
      expect(app.flow.state().saved).toEqual({ reference, ownCount: time });
    }
    expect(await app.store.countWaiting()).toBe(20);
    // The second tap asks the storage for nothing.
    expect(save).toHaveBeenCalledTimes(20);
  });

  it('takes no change while it is being saved, and leaves the next form in order', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, store } = app;
    await fillUpTo(app, 'review');
    const { save } = store;
    const before = flow.state();
    let during = before;
    jest.spyOn(store, 'save').mockImplementation(async (...given) => {
      const saving = save(...given);
      // A row of Review is tapped while Save is under way, and whatever else can be.
      flow.change('household', 'land');
      flow.answer('land', 'upto_2_acres');
      flow.addPerson();
      flow.setPeople(9);
      flow.removePerson(before.persons[1]?.id ?? '');
      flow.openCard(before.persons[1]?.id ?? '');
      flow.meetAt('no');
      flow.choosePlace(THERE);
      flow.back();
      await flow.next();
      during = flow.state();
      return saving;
    });
    await flow.save();
    await quiet();
    expect(during).toEqual({ ...before, stage: 'saving' });
    expect(flow.state()).toMatchObject({ stage: 'saved', trouble: null });
    const { answers, at_home: atHome, place } = await lastSaved(store);
    expect([answers['land'], atHome, place]).toEqual([null, 'yes', HERE]);

    await flow.addNext();
    flow.meetAt('yes');
    await flow.next();
    expect(flow.state()).toMatchObject({ page: 'consent', trouble: null });
  });

  it('says when the family agreed, which is when the first answer was given', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, store, world } = app;
    await fillUpTo(app, 'consent');
    world.now = new Date('2027-03-08T05:50:12.345Z');
    flow.answer('consent_count', 'yes');
    world.now = new Date('2027-03-08T05:51:00Z');
    flow.answer('consent_contact', 'no');
    await fillUpTo(app, 'review');
    flow.change('consent', 'consent_contact');
    world.now = new Date('2027-03-08T06:30:00Z');
    flow.answer('consent_contact', 'yes');
    await flow.next();
    await flow.save();
    const { consent, answers } = await lastSaved(store);
    expect(consent).toEqual({ at: '2027-03-08T05:50:12Z', notice_version: 1 });
    expect(answers).toMatchObject({ consent_contact: 'yes' });
  });

  it('says where the family was met', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, store } = app;
    await flow.start();
    await flow.next();
    expect(flow.state()).toMatchObject({ page: 'meeting', look: { at: 'at_home', person: null } });
    expect(problemsOf(flow)).toEqual([['at_home', null, 'mandatory_missing']]);
    flow.meetAt('no');
    expect(problemsOf(flow)).toEqual([]);
    await flow.next();
    await fillUpTo(app, 'review');
    await flow.save();
    expect((await lastSaved(store)).at_home).toBe('no');
  });
});

describe('the version of the form', () => {
  it('is that of the day a household was begun, and the next one takes the newer', async () => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    const { flow, store, world } = app;
    world.versions.push({
      versionNo: 2,
      status: 'published',
      startsAt: '2027-03-09T00:00:00Z',
      definition: VERSION_2,
    });
    await fillUpTo(app, 'review');
    world.now = new Date('2027-03-10T05:46:03Z');
    // Also after the app was away.
    await flow.close();
    await flow.start();
    expect(flow.state()).toMatchObject({ page: 'review', definition: VERSION_1 });
    await flow.save();
    const first = await lastSaved(store);
    expect(first.form_version).toBe(1);
    expect(first.answers).not.toHaveProperty('q001');

    await flow.addNext();
    expect(flow.state().definition).toBe(VERSION_2);
    await fillUpTo(app, 'added', {
      ...FAMILY,
      household: { ...FAMILY.household, land: 'none' },
    });
    await flow.next();
    expect(problemsOf(flow)).toEqual([['q001', null, 'mandatory_missing']]);
    flow.answer('q001', 'yes');
    await flow.next();
    await fillUpTo(app, 'review');
    await flow.save();
    expect(await lastSaved(store)).toMatchObject({ form_version: 2, answers: { q001: 'yes' } });
  });

  it('stays with a draft, whatever has become of it since', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, store, world } = app;
    const startsAt = '2027-01-01T00:00:00Z';
    const second = { versionNo: 2, startsAt, definition: VERSION_2 };
    // The member is in the test group, and leaves it.
    world.versions.push({ ...second, status: 'testing' });
    world.isInTestGroup = true;
    await fillUpTo(app, 'household');
    await flow.close();
    world.isInTestGroup = false;
    await flow.start();
    expect(flow.state()).toMatchObject({ page: 'household', definition: VERSION_2 });
    // Then the version is withdrawn.
    await flow.close();
    world.versions = world.versions.map((held) =>
      held.versionNo === 2 ? { ...held, status: 'withdrawn' } : held,
    );
    await flow.start();
    await fillUpTo(app, 'added', { ...FAMILY, household: { ...FAMILY.household, land: 'none' } });
    flow.answer('q001', 'no');
    await fillUpTo(app, 'review');
    await flow.save();
    expect(await lastSaved(store)).toMatchObject({ form_version: 2, answers: { q001: 'no' } });
    await flow.addNext();
    expect(flow.state().definition).toBe(VERSION_1);
  });

  it('of a draft that this app cannot draw keeps nobody from the next family', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, store } = app;
    const { recordId } = await store.createDraft(9, 'household');
    await flow.start();
    expect(flow.state()).toMatchObject({ page: 'meeting', definition: VERSION_1 });
    expect((await store.listDrafts()).map((draft) => draft.recordId)).toContain(recordId);
  });
});

describe('the draft', () => {
  it('holds each answer at once, and opens again at its page after the app is gone', async () => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    await fillUpTo(app, 'household');
    app.flow.answer('sub_community', 'sc09');
    app.flow.answer('head_name', 'Sample');
    app.flow.leaveField('head_name');
    await quiet();

    const { flow } = await appOn(phone.twin());
    await flow.start();
    expect(flow.state()).toMatchObject({
      stage: 'form',
      page: 'household',
      atHome: 'yes',
      place: HERE,
      answers: {
        consent_count: 'yes',
        consent_contact: 'no',
        sub_community: 'sc09',
        head_name: 'Sample',
      },
    });
  });

  it('holds a typed answer one second after the last key, or at the next tap', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    try {
      const app = await appOn(new PhoneFolder());
      await fillUpTo(app, 'household');
      const kept = async () => {
        await quiet();
        return (await app.store.listDrafts())[0]?.answers['mobile'];
      };
      app.flow.answer('mobile', '0');
      jest.advanceTimersByTime(TYPING_PAUSE_MS - 1);
      app.flow.answer('mobile', '09');
      jest.advanceTimersByTime(TYPING_PAUSE_MS - 1);
      expect(await kept()).toBeUndefined();
      jest.advanceTimersByTime(1);
      expect(await kept()).toBe('09');
      app.flow.answer('mobile', '091');
      app.flow.answer('ration_card', 'apl');
      expect(await kept()).toBe('091');
      // Or as soon as another field is typed in, which may be before this one says it was left.
      app.flow.answer('mobile', '0912');
      app.flow.answer('head_name', 'S');
      app.flow.leaveField('mobile');
      expect(await kept()).toBe('0912');
      expect((await app.store.listDrafts())[0]?.persons).toEqual([]);
    } finally {
      jest.useRealTimers();
    }
  });

  it('holds what the screen shows, also where the first letter of a name is taken away again', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, store } = app;
    await fillUpTo(app, 'household');
    flow.answer('head_name', 'S');
    flow.answer('head_name', '');
    flow.leaveField('head_name');
    await quiet();
    expect(flow.state().persons).toHaveLength(1);
    expect((await store.listDrafts())[0]?.persons).toEqual(flow.state().persons);
  });

  it('is there when the member leaves, and not when nothing was answered', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, store } = app;
    await flow.start();
    flow.back();
    await quiet();
    expect(flow.state().stage).toBe('closed');
    expect(await store.listDrafts()).toEqual([]);

    await fillUpTo(app, 'consent');
    flow.back();
    await quiet();
    flow.back();
    await quiet();
    expect(flow.state().stage).toBe('closed');
    expect(await store.listDrafts()).toMatchObject([{ step: 'meeting', atHome: 'yes' }]);
    expect(await store.listRecords()).toEqual([]);
  });

  it('goes back page by page, and from Review to a question and back', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow } = app;
    const page = async () => {
      await quiet();
      return flow.state().page;
    };
    await fillUpTo(app, 'review');
    const before: Page[] = ['respondent', 'members', 'household', 'place', 'consent', 'meeting'];
    for (const one of before) {
      flow.back();
      expect(await page()).toBe(one);
    }
    for (let step = 0; step < 6; step += 1) await flow.next();
    expect(await page()).toBe('review');
    flow.change('place', 'place');
    const look = { at: 'place', person: null };
    expect(flow.state()).toMatchObject({ page: 'place', isChanging: true, look });
    flow.back();
    expect(await page()).toBe('review');
    expect(flow.state().isChanging).toBe(false);
  });

  it('takes one tap at a time from a page to another, and none while it opens', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow } = app;
    const stages: string[] = [];
    const unsubscribe = flow.subscribe(() => stages.push(flow.state().stage));
    const opening = flow.start();
    flow.back();
    await opening;
    unsubscribe();
    expect([...new Set(stages)]).toEqual(['opening', 'form']);
    await fillUpTo(app, 'household');
    flow.back();
    await quiet();
    expect(flow.state().page).toBe('place');
    flow.back();
    await flow.next();
    await quiet();
    expect(flow.state().page).toBe('consent');
    const going = flow.next();
    flow.back();
    await going;
    await quiet();
    expect(flow.state().page).toBe('place');
  });

  it('is not written again when it is opened with nothing to add', async () => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    const { flow } = app;
    await fillUpTo(app, 'respondent');
    await flow.close();
    const steps: string[] = [];
    phone.fault = (step) => steps.push(step);
    await flow.start();
    await quiet();
    expect(flow.state()).toMatchObject({ page: 'respondent', stage: 'form' });
    expect(steps.length).toBeGreaterThan(0);
    expect(steps.filter((step) => /BEGIN|UPDATE|INSERT/.test(step))).toEqual([]);
  });
});

/** Back, as often as there are pages. On the first one it leaves the form. */
async function backOut({ flow }: App) {
  for (let page = 0; page < 9; page += 1) {
    flow.back();
    await quiet();
  }
}

describe.each([
  ['by the button', ({ flow }: App) => flow.next()],
  ['by Back', backOut],
  ['at once', ({ flow }: App) => flow.close()],
])('a family that does not agree, when the member leaves %s', (_how, leave) => {
  it.each([
    ['at once', 'consent' as const, () => undefined],
    [
      'after an answer to the second question',
      'consent' as const,
      ({ flow }: App) => flow.answer('consent_contact', 'yes'),
    ],
    [
      'when everything is answered',
      'review' as const,
      ({ flow }: App) => flow.change('consent', 'consent_count'),
    ],
  ])('leaves nothing, %s', async (_when, page, before) => {
    const app = await appOn(new PhoneFolder());
    const { flow, store } = app;
    await fillUpTo(app, page);
    before(app);
    flow.answer('consent_count', 'no');
    await leave(app);
    expect(flow.state()).toMatchObject({ stage: 'closed', isDeclined: true, persons: [] });
    expect(flow.state().answers).toEqual({});
    expect(await store.listDrafts()).toEqual([]);
    expect(await store.listRecords()).toEqual([]);
    // The next form is a new one, and the notice goes.
    await flow.start();
    expect(flow.state()).toMatchObject({ page: 'meeting', atHome: null, isDeclined: false });
  });
});

describe('a family that does not agree', () => {
  it('has no refusal written down, and no yes from before it', async () => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    await fillUpTo(app, 'review');
    app.flow.change('consent', 'consent_count');
    app.flow.answer('consent_count', 'no');
    // The member looks at the answers again and presses Save: the notice stands there first.
    app.flow.back();
    await quiet();
    await app.flow.save();
    const look = { at: 'consent_count', person: null };
    expect(app.flow.state()).toMatchObject({ stage: 'form', page: 'consent', look });
    expect(await app.store.listRecords()).toEqual([]);

    const { flow, store } = await appOn(phone.twin());
    expect((await store.listDrafts())[0]?.answers['consent_count']).toBeNull();
    await flow.start();
    await flow.save();
    expect(flow.state()).toMatchObject({ page: 'consent' });
    expect(problemsOf(flow)).toEqual([['consent_count', null, 'mandatory_missing']]);
  });

  it.each<[string, (app: App) => unknown]>([
    ['the other answer', ({ flow }) => flow.answer('consent_count', 'yes')],
    ['a letter', ({ flow }) => flow.answer('head_name', 'S')],
    ['another meeting place', ({ flow }) => flow.meetAt('no')],
    ['a place', ({ flow }) => flow.choosePlace(THERE)],
    ['Next', ({ flow }) => flow.next()],
    ['Save', ({ flow }) => flow.save()],
    ['a row of Review', ({ flow }) => flow.change('household', 'mobile')],
  ])(
    'is not held by %s that comes while its answers are erased, or could not be',
    async (_, tap) => {
      for (const [fault, isDone] of [
        [() => undefined, true] as const,
        [failing(FULL), false] as const,
      ]) {
        const phone = new PhoneFolder();
        const app = await appOn(phone);
        const { flow, store } = app;
        await fillUpTo(app, 'consent');
        flow.answer('consent_count', 'no');
        await quiet();
        phone.fault = fault;
        const going = flow.next();
        tap(app);
        await going;
        await quiet();
        if (!isDone) {
          expect(flow.state()).toMatchObject({ stage: 'form', trouble: { at: 'decline' } });
          tap(app);
          phone.fault = () => undefined;
          await flow.tryAgain();
        }
        expect(flow.state()).toMatchObject({ stage: 'closed', isDeclined: true, trouble: null });
        expect(await store.listDrafts()).toEqual([]);
      }
    },
  );

  it('is not held by the page that the form was on its way to when the member left', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, store } = app;
    await fillUpTo(app, 'members');
    fillPage(flow, FAMILY);
    flow.answer('consent_count', 'no');
    await Promise.all([flow.close(), flow.next()]);
    await quiet();
    expect(flow.state()).toMatchObject({ stage: 'closed', isDeclined: true, trouble: null });
    expect(await store.listDrafts()).toEqual([]);
  });

  it('is told of when the answers could not be erased, and they are when the phone can', async () => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    const { flow, store } = app;
    await fillUpTo(app, 'consent');
    flow.answer('consent_contact', 'yes');
    flow.answer('consent_count', 'no');
    await quiet();
    phone.fault = failing(BROKEN);
    await flow.next();
    expect(flow.state().trouble).toEqual({ at: 'decline', isFull: false });
    phone.fault = () => undefined;
    await flow.tryAgain();
    expect(flow.state()).toMatchObject({ stage: 'closed', isDeclined: true, trouble: null });
    expect(await store.listDrafts()).toEqual([]);
  });

  it('is told of before the member leaves it on a phone that cannot erase', async () => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    const { flow, store } = app;
    await fillUpTo(app, 'consent');
    flow.answer('consent_count', 'no');
    await quiet();
    phone.fault = failing(BROKEN);
    const troubles: unknown[] = [];
    while (flow.state().stage === 'form' && troubles.length < 4) {
      flow.back();
      await quiet();
      troubles.push(flow.state().trouble?.at);
    }
    // The page before was not written down, the answers were not erased, and then Home.
    expect(troubles).toEqual(['answer', 'decline', undefined]);
    expect(flow.state()).toMatchObject({ stage: 'closed', isDeclined: false });
    // It is still the unfinished family, without a yes, and can be ended when the phone can.
    phone.fault = () => undefined;
    await flow.start();
    expect(flow.state()).toMatchObject({ page: 'consent', answers: { consent_count: null } });
    flow.answer('consent_count', 'no');
    await flow.next();
    expect(await store.listDrafts()).toEqual([]);
  });
});

describe('what the member is led to', () => {
  it('is the first problem, each time that Next is pressed', async () => {
    const { flow, ...app } = await appOn(new PhoneFolder());
    await fillUpTo({ flow, ...app }, 'household');
    flow.answer('sub_community', 'sc04');
    flow.answer('head_name', 'Sample');
    flow.answer('mobile', '091234567');
    await flow.next();
    const first = flow.state();
    expect(first).toMatchObject({ page: 'household', look: { at: 'mobile', person: null } });
    expect(problemsOf(flow)).toEqual([
      ['mobile', null, 'mobile_not_ten_digits'],
      ['ration_card', null, 'mandatory_missing'],
    ]);
    await flow.next();
    expect(flow.state().look).toEqual(first.look);
    expect(flow.state().look).not.toBe(first.look);
    // It goes as soon as the answer changes, and the others stay.
    flow.answer('mobile', '09123456789');
    expect(problemsOf(flow)).toEqual([['ration_card', null, 'mandatory_missing']]);
  });

  it('is the place of the last household, which counts once the member goes on', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, store } = app;
    await fillUpTo(app, 'place');
    expect(flow.state().place).toBeNull();
    await flow.next();
    expect(problemsOf(flow)).toEqual([['place', null, 'mandatory_missing']]);
    expect(flow.state().problems[0]?.words).toBe('place.missing');
    flow.choosePlace(THERE);
    await fillUpTo(app, 'review');
    await flow.save();

    await flow.addNext();
    await fillUpTo(app, 'place');
    expect(flow.state().place).toEqual(THERE);
    expect((await store.listDrafts())[0]?.place).toBeNull();
    flow.choosePlace(HERE);
    await flow.next();
    expect((await store.listDrafts())[0]?.place).toEqual(HERE);
    // A new place that is only half chosen is no place, and the old one does not stand in for it.
    flow.back();
    await quiet();
    flow.choosePlace(null);
    await flow.next();
    expect(problemsOf(flow)).toEqual([['place', null, 'mandatory_missing']]);
  });
});

describe('Add next household', () => {
  it('begins with the place and the sub-community of the one before, and nothing else', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow } = app;
    await flow.start();
    expect(flow.state()).toMatchObject({ place: null, lastSubCommunity: null });
    flow.choosePlace(THERE);
    await fillUpTo(app, 'review');
    await flow.save();
    await flow.addNext();
    expect(flow.state()).toMatchObject({
      stage: 'form',
      page: 'meeting',
      place: THERE,
      lastSubCommunity: 'sc04',
      atHome: null,
      persons: [],
      passed: [],
      saved: null,
    });
    expect(flow.state().answers).toEqual({ respondent: null });
  });

  it('is a new one, also where another is unfinished, and has the place of that one', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, store, world } = app;
    await fillUpTo(app, 'review');
    await flow.save();
    // Work on another family, later than the household that was saved.
    world.now = new Date(world.now.getTime() + 60_000);
    await flow.addNext();
    flow.choosePlace(THERE);
    await fillUpTo(app, 'household');
    await flow.close();
    await flow.addNext();
    expect(flow.state()).toMatchObject({ page: 'meeting', place: THERE });
    expect(await store.listDrafts()).toHaveLength(2);
  });

  it('counts the own households up, one for each of five', async () => {
    const app = await appOn(new PhoneFolder());
    const counts: unknown[] = [];
    for (let time = 0; time < 5; time += 1) {
      await fillUpTo(app, 'review', familyOf(1));
      await app.flow.save();
      counts.push(app.flow.state().saved?.ownCount);
    }
    expect(counts).toEqual([1, 2, 3, 4, 5]);
  });

  it('is offered after a household that is safe but could not be counted', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, store } = app;
    await fillUpTo(app, 'review');
    jest.spyOn(store, 'countByState').mockRejectedValue(new StorageError(BROKEN));
    await flow.save();
    const saved = { reference: 'K7FM-0001', ownCount: null };
    expect(flow.state()).toMatchObject({ stage: 'saved', trouble: null, saved });
    await flow.addNext();
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'meeting' });
  });
});

describe('a phone in trouble', () => {
  it('warns below 50 MB, and says nothing where it cannot tell', async () => {
    const phone = new PhoneFolder();
    const { flow } = await appOn(phone);
    phone.freeBytes = LOW_SPACE_BYTES;
    expect(flow.lowSpace()).toBeNull();
    phone.freeBytes = LOW_SPACE_BYTES - 1;
    expect(flow.lowSpace()).toBe(49_999_999);
    // It is a warning: the form opens all the same.
    await flow.start();
    expect(flow.state().stage).toBe('form');
    Object.defineProperty(phone, 'freeBytes', {
      get: () => {
        throw new Error('no answer');
      },
    });
    expect(flow.lowSpace()).toBeNull();
  });

  it.each([
    ['full', FULL, true],
    ['broken', BROKEN, false],
  ])('that is %s keeps the draft at Save, with every answer', async (_how, code, isFull) => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    const { flow, store } = app;
    await fillUpTo(app, 'review');
    const [before] = await store.listDrafts();
    phone.fault = failing(code);
    await flow.save();
    const trouble = { at: 'save', isFull };
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'review', trouble });
    expect(await store.listDrafts()).toEqual([before]);
    expect(before?.answers).toMatchObject({ mobile: MOBILE });
    expect(before?.persons).toHaveLength(5);
    // Back leads to the answers, not away from them.
    flow.back();
    expect(flow.state()).toMatchObject({ page: 'review', trouble: null });
    await flow.save();
    phone.fault = () => undefined;
    await flow.tryAgain();
    expect(flow.state()).toMatchObject({ stage: 'saved', trouble: null });
    expect(await store.countWaiting()).toBe(1);
  });

  it('opens no form, says so, and opens it when tried again', async () => {
    const phone = new PhoneFolder();
    const { flow, store } = await appOn(phone);
    phone.fault = failing(FULL);
    await flow.start();
    const trouble = { at: 'start', isFull: true };
    expect(flow.state()).toMatchObject({ stage: 'opening', trouble });
    phone.fault = () => undefined;
    await flow.tryAgain();
    expect(flow.state()).toMatchObject({ stage: 'form', trouble: null });
    expect(await store.listDrafts()).toHaveLength(1);
  });

  it('stops at an answer that it does not keep, and goes on when it does', async () => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    const { flow, store } = app;
    await fillUpTo(app, 'household');
    phone.fault = failing(BROKEN);
    flow.answer('sub_community', 'sc02');
    flow.answer('head_name', 'Sample');
    flow.answer('ration_card', 'apl');
    await quiet();
    expect(flow.state()).toMatchObject({ page: 'household', trouble: { at: 'answer' } });
    phone.fault = () => undefined;
    await flow.tryAgain();
    expect(flow.state()).toMatchObject({ page: 'household', trouble: null });
    const [draft] = await store.listDrafts();
    expect(draft?.answers).toMatchObject({ sub_community: 'sc02', ration_card: 'apl' });
    expect(draft?.persons).toMatchObject([{ answers: { name: 'Sample', relation: 'head' } }]);
  });

  it('gets what it did not keep in the order in which it was done', async () => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    const { flow, store } = app;
    await fillUpTo(app, 'members');
    const head = flow.state().persons[0]?.id;
    phone.fault = failing(BROKEN);
    // The name of the head stands in two places, and the last one that was written counts.
    flow.answer('name', 'First', head);
    flow.leaveField('name', head);
    flow.answer('head_name', 'Second');
    flow.leaveField('head_name');
    flow.answer('name', 'Third', head);
    flow.leaveField('name', head);
    await quiet();
    phone.fault = () => undefined;
    await flow.tryAgain();
    expect(flow.state()).toMatchObject({ trouble: null, answers: { head_name: 'Third' } });
    expect((await store.listDrafts())[0]?.persons[0]?.answers['name']).toBe('Third');
  });

  it('keeps all that was said of a head whose name was typed again before it was kept', async () => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    const { flow, store } = app;
    await fillUpTo(app, 'household');
    phone.fault = failing(FULL);
    flow.answer('head_name', 'Sampl');
    flow.leaveField('head_name');
    flow.answer('gender', 'female', flow.state().persons[0]?.id);
    flow.answer('head_name', 'Sample');
    flow.leaveField('head_name');
    await quiet();
    phone.fault = () => undefined;
    await flow.tryAgain();
    const { persons } = flow.state();
    expect(persons).toMatchObject([{ answers: { name: 'Sample', gender: 'female' } }]);
    expect((await store.listDrafts())[0]?.persons).toEqual(persons);
  });

  it('lets the member leave, with the answers before the trouble', async () => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    const { flow } = app;
    await fillUpTo(app, 'household');
    phone.fault = failing(BROKEN);
    flow.answer('sub_community', 'sc02');
    await quiet();
    flow.back();
    await quiet();
    expect(flow.state().stage).toBe('closed');
    phone.fault = () => undefined;
    await flow.start();
    expect(flow.state()).toMatchObject({ page: 'household', place: HERE, trouble: null });
    expect(flow.state().answers).not.toHaveProperty('sub_community');
  });
});

describe('another member on the same phone', () => {
  it('sees nothing of the form that was open, which stays with its member', async () => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    const { flow, world } = app;
    await fillUpTo(app, 'review');
    flow.followMember();
    expect(flow.state().page).toBe('review');
    world.store = (await appOn(phone, BINA)).store;
    flow.followMember();
    expect(flow.state()).toMatchObject({ stage: 'closed', place: null, persons: [] });
    expect(flow.state().answers).toEqual({});
    await flow.start();
    expect(flow.state()).toMatchObject({ page: 'meeting', place: null, persons: [] });
    expect(flow.state().answers).toEqual({ respondent: null });
    await flow.close();
    world.store = app.store;
    await flow.start();
    expect(flow.state()).toMatchObject({ page: 'review', answers: { head_name: HEAD } });
    expect(flow.state().persons).toHaveLength(5);
  });

  it('gets nothing of what the one before was typing while they signed in', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    try {
      const phone = new PhoneFolder();
      const app = await appOn(phone);
      const { flow, world } = app;
      await fillUpTo(app, 'household');
      const { store: bina } = await appOn(phone, BINA);
      flow.answer('head_name', 'Sample');
      world.store = bina;
      flow.followMember();
      await flow.start();
      jest.advanceTimersByTime(TYPING_PAUSE_MS);
      await quiet();
      expect(flow.state().persons).toEqual([]);
      const drafts = await bina.listDrafts();
      expect(drafts.map(({ answers, persons }) => [answers, persons])).toEqual([[{}, []]]);
    } finally {
      jest.useRealTimers();
    }
  });

  it.each([
    ['opens', () => undefined],
    [
      'cannot be read',
      () => {
        throw new StorageError(BROKEN);
      },
    ],
  ])('sees nothing of a form that %s while they sign in', async (_how, fault) => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    const { flow, world } = app;
    await fillUpTo(app, 'review');
    await flow.close();
    const { store: bina } = await appOn(phone, BINA);
    phone.fault = fault;
    const opening = flow.start();
    world.store = bina;
    flow.followMember();
    void flow.start();
    await opening;
    phone.fault = () => undefined;
    expect(flow.state()).toMatchObject({ stage: 'closed', place: null, trouble: null });
    expect(flow.state().answers).toEqual({});
    expect(await bina.listDrafts()).toEqual([]);
    await flow.start();
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'meeting', place: null });
    expect(flow.state().persons).toEqual([]);
  });

  it.each<[string, (phone: PhoneFolder, app: App) => Promise<RecordStore>]>([
    ['they sign in', async (phone) => (await appOn(phone, BINA)).store],
    // The file stays open then, and a new store stands on it.
    ['its own member signs in again', async (_phone, { store }) => ({ ...store })],
  ])('takes no answer out of a household that is being saved while %s', async (_who, storeOf) => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    const { flow, store, world } = app;
    await fillUpTo(app, 'review');
    const { persons } = flow.state();
    const now = await storeOf(phone, app);
    const saving = flow.save();
    world.store = now;
    flow.followMember();
    await saving;
    expect(await store.listDrafts()).toEqual([]);
    const saved = await lastSaved(store);
    expect(saved).toMatchObject({
      consent: { at: '2027-03-08T05:46:03Z' },
      answers: { consent_count: 'yes', head_name: HEAD, mobile: MOBILE, ration_card: 'bpl' },
    });
    expect(saved.persons).toMatchObject(persons.map(({ id }) => ({ id })));
    expect(saved.persons[4]?.answers).toMatchObject(FAMILY.people[4] ?? {});
  });

  /** The member before saves a household while Bina opens a form. `goOn` ends that Save. */
  async function binaDuringSave() {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    const { flow, store, world } = app;
    await fillUpTo(app, 'review');
    const { store: bina } = await appOn(phone, BINA);
    const { updateDraft } = store;
    let letGo = () => undefined as void;
    jest.spyOn(store, 'updateDraft').mockImplementationOnce(async (...given) => {
      await new Promise<void>((done) => (letGo = done));
      return updateDraft(...given);
    });
    flow.answer('head_name', 'Sample');
    const saving = flow.save();
    await quiet();
    world.store = bina;
    flow.followMember();
    await flow.start();
    const goOn = async () => {
      letGo();
      await saving;
    };
    return { flow, store, bina, goOn };
  }

  it('has a form of their own while the one before is still being saved', async () => {
    const { flow, store, bina, goOn } = await binaDuringSave();
    flow.meetAt('no');
    await goOn();
    await flow.next();
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'consent', trouble: null });
    expect(await bina.listDrafts()).toMatchObject([{ step: 'consent', atHome: 'no' }]);
    const saved = await lastSaved(store);
    expect(saved).toMatchObject({ at_home: 'yes', answers: { head_name: 'Sample' } });
    expect(saved.persons[0]?.answers['name']).toBe('Sample');
    expect(saved.persons).toHaveLength(5);
  });

  it('has a trouble of their own, which does not stop the Save of the one before', async () => {
    const { flow, store, bina, goOn } = await binaDuringSave();
    jest.spyOn(bina, 'putProgress').mockRejectedValue(new RecordStoreError('storage_full'));
    flow.meetAt('no');
    await goOn();
    const trouble = { at: 'answer', isFull: true };
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'meeting', trouble });
    expect(await store.listDrafts()).toEqual([]);
    expect((await lastSaved(store)).answers['head_name']).toBe('Sample');
  });

  describe.each([
    ['the first write', 1, () => undefined],
    ['a write that fails', 1, failing(FULL)],
    ['a second write that fails too', 2, failing(FULL)],
  ])('who is signed in at %s', (_when, turn, fault) => {
    it.each<[string, (app: App) => unknown]>([
      ['a step', ({ flow }) => flow.back()],
      [
        'a refusal',
        ({ flow }) => {
          flow.change('consent', 'consent_count');
          flow.answer('consent_count', 'no');
          return flow.next();
        },
      ],
      [
        'Save',
        ({ flow }) => {
          flow.answer('head_name', 'Sample');
          return flow.save();
        },
      ],
    ])('sees nothing of %s that was under way', async (_what, begin) => {
      const phone = new PhoneFolder();
      const app = await appOn(phone);
      const { flow, world } = app;
      await fillUpTo(app, 'review');
      const { store: bina } = await appOn(phone, BINA);
      let writes = 0;
      let closed: unknown = null;
      phone.fault = (step) => {
        if (WRITING.test(step) && (writes += 1) === turn) {
          world.store = bina;
          flow.followMember();
          closed = flow.state();
        }
        fault(step);
      };
      await begin(app);
      await quiet();
      expect(closed).toMatchObject({ stage: 'closed', persons: [], place: null });
      expect(flow.state()).toBe(closed);
    });
  });

  it.each<[string, (app: App, phone: PhoneFolder) => Promise<unknown>]>([
    [
      'the household that was saved',
      async (app) => {
        await fillUpTo(app, 'review');
        await app.flow.save();
        expect(app.flow.state().saved).not.toBeNull();
      },
    ],
    [
      'the family that did not agree',
      async (app) => {
        await fillUpTo(app, 'consent');
        app.flow.answer('consent_count', 'no');
        await app.flow.next();
        expect(app.flow.state().isDeclined).toBe(true);
      },
    ],
    [
      'the form that could not be opened',
      async ({ flow }, phone) => {
        phone.fault = () => {
          throw new StorageError(BROKEN);
        };
        await flow.start();
        expect(flow.state().trouble).not.toBeNull();
        phone.fault = () => undefined;
      },
    ],
  ])('is told nothing of %s before they signed in', async (_what, begin) => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    const { flow, world } = app;
    await begin(app, phone);
    const said = flow.state();
    flow.followMember();
    expect(flow.state()).toBe(said);
    world.store = (await appOn(phone, BINA)).store;
    flow.followMember();
    const nothing = { stage: 'closed', saved: null, isDeclined: false, trouble: null };
    expect(flow.state()).toMatchObject(nothing);
    await flow.start();
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'meeting', trouble: null });
  });

  it('is told nothing of an answer that the phone could not keep before they signed in', async () => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    const { flow, world } = app;
    await fillUpTo(app, 'household');
    const { store: bina } = await appOn(phone, BINA);
    phone.fault = (step) => {
      world.store = bina;
      flow.followMember();
      failing(BROKEN)(step);
    };
    flow.answer('sub_community', 'sc02');
    await quiet();
    phone.fault = () => undefined;
    expect(flow.state()).toMatchObject({ stage: 'closed', trouble: null });
    await flow.start();
    flow.meetAt('yes');
    await flow.next();
    expect(flow.state()).toMatchObject({ page: 'consent', trouble: null });
  });

  it('is told nothing of it either where they have given the same answer meanwhile', async () => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    const { flow, store, world } = app;
    await flow.start();
    const { store: bina } = await appOn(phone, BINA);
    let fail = () => undefined as void;
    jest
      .spyOn(store, 'putProgress')
      .mockImplementationOnce(
        () => new Promise((_, no) => (fail = () => no(new RecordStoreError('storage_failed')))),
      );
    flow.meetAt('yes');
    await quiet();
    world.store = bina;
    flow.followMember();
    await flow.start();
    const troubles = new Set();
    flow.subscribe(() => troubles.add(flow.state().trouble));
    flow.meetAt('yes');
    fail();
    await quiet();
    expect([...troubles]).toEqual([null]);
    expect(await bina.listDrafts()).toMatchObject([{ atHome: 'yes' }]);
  });

  it('opens nothing while nobody is in', async () => {
    const { flow, world } = await appOn(new PhoneFolder());
    world.store = null;
    await flow.start();
    expect(flow.state().trouble).toEqual({ at: 'start', isFull: false });
  });
});

describe('the timing marks', () => {
  it('are taken for a form that opens, a step and a household', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow } = app;
    // The screen says so, after each change.
    let stood = '';
    flow.subscribe(() => {
      const { stage, page } = flow.state();
      if (stood === `${stage}${page}` || (stage !== 'form' && stage !== 'saved')) return;
      stood = `${stage}${page}`;
      flow.timing.drawn();
    });
    await fillUpTo(app, 'review');
    await flow.save();
    const taken = flow.timing.taken();
    expect(taken.add_household).toHaveLength(1);
    expect(taken.step).toHaveLength(6);
    expect(taken.save).toHaveLength(1);
  });
});
