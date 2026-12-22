/** @jest-environment node */
import { list } from '@/services/places';
import { ANNA, BINA, NOW, openStoreOn, syntheticHouseholds } from '@/services/record-store/testing';
import { isFormatOne } from '@/services/record-store/testing-format';
import type { RecordStore } from '@/services/record-store/store';
import type { Place } from '@/services/record-store/types';
import { PhoneFolder } from '@/storage/node/phone';
import { StorageError } from '@/storage/ports';

import { createCollection, LOW_SPACE_BYTES, TYPING_PAUSE_MS } from './flow';
import { createTiming } from '../timing';

/** The first or the last place on every level of the fixed list. */
function placeAt(end: 0 | -1): Place {
  const inside = (level: Parameters<typeof list>[0], parent: string | null) =>
    list(level, parent).at(end)?.id ?? '';
  const district = inside('district', null);
  const taluk = inside('taluk', district);
  const hobli = inside('hobli', taluk);
  return {
    district_id: district,
    taluk_id: taluk,
    hobli_id: hobli,
    village_id: inside('village', hobli),
  };
}
const HERE = placeAt(0);
const THERE = placeAt(-1);

/** An app on this phone, with one member's file open. */
async function appOn(phone: PhoneFolder, memberId = ANNA) {
  const { store } = await openStoreOn(phone, memberId);
  let now = 0;
  const signedIn = { store: store as RecordStore | null };
  const flow = createCollection({
    records: () => signedIn.store,
    freeBytes: () => phone.freeBytes,
    clock: { now: () => NOW },
    timing: createTiming(() => (now += 5)),
  });
  return { store, flow, signedIn };
}
type App = Awaited<ReturnType<typeof appOn>>;

const [family] = syntheticHouseholds(1);
if (family === undefined) throw new Error('The generator gave no household.');
const HEAD = family.members[0]?.name_kn ?? '';

/** From Add household up to a page, with the answers of a synthetic family. */
async function fillUpTo({ flow }: App, page: 'consent' | 'place' | 'household' | 'review') {
  await flow.start();
  flow.meetAt('yes');
  await flow.next();
  if (page === 'consent') return;
  flow.choose('consent_count', 'yes');
  flow.choose('consent_contact', 'no');
  await flow.next();
  if (page === 'place') return;
  if (flow.state().place === null) flow.choosePlace(HERE);
  await flow.next();
  if (page === 'household') return;
  flow.choose('sub_community', 'sc04');
  flow.type('head_name', HEAD);
  flow.type('mobile', family?.mobile ?? '');
  flow.choose('ration_card', 'bpl');
  await flow.next();
}
const contentOf = async (store: RecordStore, recordId: string) => {
  const revision = await store.readRevision(recordId, 1);
  if (revision === null) throw new Error('There is no such record.');
  return JSON.parse(new TextDecoder().decode(revision.bytes)) as Record<string, unknown>;
};
/** Everything that was begun has been done. */
async function quiet() {
  for (let turn = 0; turn < 20; turn += 1) await new Promise(setImmediate);
}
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
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'review', problems: {} });
    flow.change('household', 'land');
    flow.choose('land', 'upto_2_acres');
    await flow.next();
    await flow.save();

    expect(flow.state()).toMatchObject({ stage: 'saved', reference: 'K7FM-0001' });
    expect(flow.state().answers).toEqual({});
    expect(await store.listDrafts()).toEqual([]);
    const [record] = await store.listRecords();
    const content = await contentOf(store, record?.id ?? '');
    expect(isFormatOne(content)).toBe(true);
    expect(content).toMatchObject({
      form_version: 1,
      consent: { at: '2027-03-08T05:46:03Z', notice_version: 1 },
      place: HERE,
      persons: [],
      flags: [],
      location: { reason: 'rule_off' },
      at_home: 'yes',
    });
    // Asked and not answered is null; what was not asked is not there at all.
    expect(content['answers']).toEqual({
      consent_count: 'yes',
      consent_contact: 'no',
      sub_community: 'sc04',
      head_name: HEAD,
      mobile: family.mobile,
      ration_card: 'bpl',
      income_band: null,
      house_ownership: null,
      house_type: null,
      land: 'upto_2_acres',
    });
  });

  it('holds the name of another sub-community only while Other is chosen', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, store } = app;
    const named = async () => {
      const [record] = await store.listRecords();
      return (await contentOf(store, record?.id ?? ''))['answers'] as Record<string, unknown>;
    };
    await fillUpTo(app, 'review');
    flow.change('household', 'sub_community');
    flow.choose('sub_community', 'other');
    await flow.next();
    expect(flow.state().problems).toEqual({ sub_community_other: 'missing' });
    flow.type('sub_community_other', '  Sample  name ');
    await flow.next();
    await flow.save();
    expect(await named()).toMatchObject({ sub_community_other: 'Sample name' });

    await fillUpTo(app, 'review');
    flow.change('household', 'sub_community');
    flow.choose('sub_community', 'other');
    flow.type('sub_community_other', 'Sample');
    flow.choose('sub_community', 'sc01');
    await flow.next();
    await flow.save();
    expect(await named()).not.toHaveProperty('sub_community_other');
  });

  it('keeps what is typed as it is typed, and saves it as NFC without spare spaces', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, store } = app;
    await fillUpTo(app, 'review');
    flow.change('household', 'head_name');
    // KO, written as its parts: what some keyboards send.
    const typed = ' \u0C95\u0CC6\u0CC2\u0CD5\u0CB2\u0CBE\u0CB0  ';
    flow.type('head_name', typed);
    expect(flow.state().answers['head_name']).toBe(typed);
    await flow.next();
    expect(flow.state().answers['head_name']).toBe(typed);
    await flow.save();
    const [record] = await store.listRecords();
    const { answers } = (await contentOf(store, record?.id ?? '')) as {
      answers: Record<string, string>;
    };
    expect(answers['head_name']).toBe('\u0C95\u0CCB\u0CB2\u0CBE\u0CB0');
    expect(record?.headName).toBe('\u0C95\u0CCB\u0CB2\u0CBE\u0CB0');
  });

  it('takes no change while it is being saved, and leaves the next form in order', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, store } = app;
    await fillUpTo(app, 'review');
    const { save } = store;
    let during = flow.state();
    jest.spyOn(store, 'save').mockImplementation(async (...given) => {
      const saving = save(...given);
      // A row of Review is tapped while Save is under way.
      flow.change('household', 'land');
      during = flow.state();
      // An answer that comes all the same finds the draft gone.
      flow.choose('land', 'upto_2_acres');
      return saving;
    });
    await flow.save();
    await quiet();
    expect(during).toMatchObject({ stage: 'saving', page: 'review' });
    expect(flow.state().stage).toBe('saved');
    const [record] = await store.listRecords();
    expect(await contentOf(store, record?.id ?? '')).toMatchObject({ answers: { land: null } });

    await flow.start();
    flow.meetAt('yes');
    await flow.next();
    expect(flow.state()).toMatchObject({ page: 'consent', trouble: null });
  });

  it('is one record after two taps on Save', async () => {
    const app = await appOn(new PhoneFolder());
    for (let time = 1; time <= 20; time += 1) {
      await fillUpTo(app, 'review');
      await Promise.all([app.flow.save(), app.flow.save()]);
      expect(app.flow.state().reference).toBe(`K7FM-${String(time).padStart(4, '0')}`);
    }
    expect(await app.store.countWaiting()).toBe(20);
  });
});

describe('the draft', () => {
  it('holds each answer at once, and opens again at its page after the app is gone', async () => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    await fillUpTo(app, 'household');
    app.flow.choose('sub_community', 'sc09');
    app.flow.type('head_name', HEAD);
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
        head_name: HEAD,
      },
    });
  });

  it('holds a typed answer one second after the last key', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    try {
      const app = await appOn(new PhoneFolder());
      await fillUpTo(app, 'household');
      const kept = async () => {
        await quiet();
        return (await app.store.listDrafts())[0]?.answers['mobile'];
      };
      app.flow.type('mobile', '0');
      jest.advanceTimersByTime(TYPING_PAUSE_MS - 1);
      app.flow.type('mobile', '09');
      jest.advanceTimersByTime(TYPING_PAUSE_MS - 1);
      expect(await kept()).toBeUndefined();
      jest.advanceTimersByTime(1);
      expect(await kept()).toBe('09');
    } finally {
      jest.useRealTimers();
    }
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
    for (const before of ['household', 'place', 'consent', 'meeting']) {
      flow.back();
      expect(await page()).toBe(before);
    }
    for (let step = 0; step < 4; step += 1) await flow.next();
    expect(await page()).toBe('review');
    flow.change('place', 'place');
    expect(flow.state()).toMatchObject({ page: 'place', isChanging: true, look: { at: 'place' } });
    flow.back();
    expect(await page()).toBe('review');
    expect(flow.state().isChanging).toBe(false);
  });
});

/** Back, as often as there are pages. On the first one it leaves the form. */
async function backOut({ flow }: App) {
  for (let page = 0; page < 6; page += 1) {
    flow.back();
    await quiet();
  }
}

describe.each([
  ['by the button', ({ flow }: App) => flow.next()],
  ['by Back', backOut],
])('a family that does not agree, when the member leaves %s', (_how, leave) => {
  it.each([
    ['at once', 'consent' as const, () => undefined],
    [
      'after an answer to the second question',
      'consent' as const,
      ({ flow }: App) => flow.choose('consent_contact', 'yes'),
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
    flow.choose('consent_count', 'no');
    await leave(app);
    expect(flow.state()).toMatchObject({ stage: 'closed', isDeclined: true });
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
    app.flow.choose('consent_count', 'no');
    // The member looks at the answers again and presses Save: the notice stands there first.
    app.flow.back();
    await quiet();
    await app.flow.save();
    expect(app.flow.state()).toMatchObject({ stage: 'form', page: 'consent' });
    expect(await app.store.listRecords()).toEqual([]);

    const { flow, store } = await appOn(phone.twin());
    expect((await store.listDrafts())[0]?.answers['consent_count']).toBeNull();
    await flow.start();
    await flow.save();
    expect(flow.state()).toMatchObject({ page: 'consent', problems: { consent_count: 'missing' } });
  });

  it('is told of when the answers could not be erased, and they are when the phone can', async () => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    const { flow, store } = app;
    await fillUpTo(app, 'consent');
    flow.choose('consent_contact', 'yes');
    flow.choose('consent_count', 'no');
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
    flow.choose('consent_count', 'no');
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
    flow.choose('consent_count', 'no');
    await flow.next();
    expect(await store.listDrafts()).toEqual([]);
  });
});

describe('what the member is led to', () => {
  it('is the next question without an answer, after a tap', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow } = app;
    await fillUpTo(app, 'consent');
    flow.choose('consent_count', 'yes');
    expect(flow.state().look).toEqual({ at: 'consent_contact' });
    flow.choose('consent_contact', 'yes');
    await flow.next();
    flow.choosePlace(HERE);
    await flow.next();
    flow.choose('sub_community', 'other');
    expect(flow.state().look).toEqual({ at: 'sub_community_other' });
    flow.choose('ration_card', 'apl');
    expect(flow.state().look).toEqual({ at: 'income_band' });
    // A second thought about the same question does not move the page.
    const { look } = flow.state();
    flow.choose('ration_card', 'bpl');
    expect(flow.state().look).toBe(look);
  });

  it('is the first problem, each time that Next is pressed', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow } = app;
    await fillUpTo(app, 'household');
    flow.choose('sub_community', 'sc04');
    flow.type('head_name', HEAD);
    flow.type('mobile', '091234567');
    await flow.next();
    const first = flow.state();
    expect(first).toMatchObject({
      page: 'household',
      problems: { mobile: 'not_ten_digits', ration_card: 'missing' },
      look: { at: 'mobile' },
    });
    await flow.next();
    expect(flow.state().look).toEqual({ at: 'mobile' });
    expect(flow.state().look).not.toBe(first.look);
    // It goes as soon as the answer changes, and is looked for again when the field is left.
    flow.type('mobile', '09123456789');
    expect(flow.state().problems).toEqual({ ration_card: 'missing' });
    flow.leaveField('mobile');
    expect(flow.state().problems).toMatchObject({ mobile: 'not_ten_digits' });
    flow.type('mobile', '');
    flow.leaveField('mobile');
    expect(flow.state().problems).toEqual({ ration_card: 'missing' });
  });

  it('is the place of the last household, which counts once the member goes on', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, store } = app;
    await fillUpTo(app, 'place');
    expect(flow.state().place).toBeNull();
    flow.choosePlace(HERE);
    await flow.next();
    await flow.close();
    await fillUpTo(app, 'review');
    await flow.save();
    expect(flow.state().reference).toBe('K7FM-0001');

    await fillUpTo(app, 'place');
    expect(flow.state().place).toEqual(HERE);
    expect((await store.listDrafts())[0]?.place).toBeNull();
    flow.choosePlace(THERE);
    await flow.next();
    expect((await store.listDrafts())[0]?.place).toEqual(THERE);
    flow.back();
    await quiet();
    flow.choosePlace(HERE);
    await flow.next();
    flow.choose('sub_community', 'sc04');
    flow.type('head_name', HEAD);
    flow.type('mobile', family.mobile);
    flow.choose('ration_card', 'none');
    await flow.next();
    await flow.save();
    expect(flow.state().reference).toBe('K7FM-0002');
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
    expect(flow.state()).toMatchObject({
      stage: 'form',
      page: 'review',
      trouble: { at: 'save', isFull },
    });
    expect(await store.listDrafts()).toEqual([before]);
    expect(before?.answers).toMatchObject({ head_name: HEAD, mobile: family.mobile });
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
    expect(flow.state()).toMatchObject({
      stage: 'opening',
      trouble: { at: 'start', isFull: true },
    });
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
    flow.choose('sub_community', 'sc02');
    flow.type('head_name', HEAD);
    await quiet();
    expect(flow.state()).toMatchObject({ page: 'household', trouble: { at: 'answer' } });
    phone.fault = () => undefined;
    await flow.tryAgain();
    expect(flow.state()).toMatchObject({ page: 'household', trouble: null });
    expect((await store.listDrafts())[0]?.answers).toMatchObject({
      sub_community: 'sc02',
      head_name: HEAD,
    });
  });

  it('lets the member leave, with the answers before the trouble', async () => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    const { flow } = app;
    await fillUpTo(app, 'household');
    phone.fault = failing(BROKEN);
    flow.choose('sub_community', 'sc02');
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
    const { flow, signedIn } = app;
    await fillUpTo(app, 'review');
    flow.followMember();
    expect(flow.state().page).toBe('review');
    signedIn.store = (await appOn(phone, BINA)).store;
    flow.followMember();
    expect(flow.state()).toMatchObject({ stage: 'closed', place: null });
    expect(flow.state().answers).toEqual({});
    await flow.start();
    expect(flow.state()).toMatchObject({ page: 'meeting', place: null });
    expect(flow.state().answers).toEqual({});
    await flow.close();
    signedIn.store = app.store;
    await flow.start();
    expect(flow.state()).toMatchObject({ page: 'review', answers: { head_name: HEAD } });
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
    const { flow, signedIn } = app;
    await fillUpTo(app, 'review');
    await flow.close();
    const { store: bina } = await appOn(phone, BINA);
    phone.fault = fault;
    const opening = flow.start();
    signedIn.store = bina;
    flow.followMember();
    await opening;
    phone.fault = () => undefined;
    expect(flow.state()).toMatchObject({ stage: 'closed', place: null, trouble: null });
    expect(flow.state().answers).toEqual({});
    await flow.start();
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'meeting', place: null });
    expect(flow.state().answers).toEqual({});
  });

  it.each([
    ['they sign in', async (phone: PhoneFolder) => (await appOn(phone, BINA)).store],
    // The file stays open then, and a new store stands on it.
    [
      'its own member signs in again',
      async (_phone: PhoneFolder, { store }: App) => ({ ...store }),
    ],
  ])('takes no answer out of a household that is being saved while %s', async (_who, storeOf) => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    const { flow, store, signedIn } = app;
    await fillUpTo(app, 'review');
    const now = await storeOf(phone, app);
    const saving = flow.save();
    signedIn.store = now;
    flow.followMember();
    await saving;
    expect(await store.listDrafts()).toEqual([]);
    const [record] = await store.listRecords();
    expect(await contentOf(store, record?.id ?? '')).toMatchObject({
      consent: { at: '2027-03-08T05:46:03Z' },
      answers: { consent_count: 'yes', head_name: HEAD, mobile: family.mobile, ration_card: 'bpl' },
    });
  });

  it('has a form of their own while the one before is still being saved', async () => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    const { flow, store, signedIn } = app;
    await fillUpTo(app, 'review');
    const { store: bina } = await appOn(phone, BINA);
    const { putAnswer } = store;
    let goOn = () => undefined as void;
    jest.spyOn(store, 'putAnswer').mockImplementationOnce(async (...given) => {
      await new Promise<void>((done) => (goOn = done));
      return putAnswer(...given);
    });
    flow.type('head_name', 'Sample');
    const saving = flow.save();
    await quiet();
    signedIn.store = bina;
    flow.followMember();
    await flow.start();
    flow.meetAt('no');
    goOn();
    await saving;
    await flow.next();
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'consent', trouble: null });
    expect(await bina.listDrafts()).toMatchObject([{ step: 'consent', atHome: 'no' }]);
    const [record] = await store.listRecords();
    expect(await contentOf(store, record?.id ?? '')).toMatchObject({
      at_home: 'yes',
      consent: { at: '2027-03-08T05:46:03Z' },
      answers: { consent_count: 'yes', head_name: 'Sample', mobile: family.mobile },
    });
  });

  describe.each([
    ['the first write', 1, () => undefined],
    ['a write that fails', 1, failing(FULL)],
    ['a second write that fails too', 2, failing(FULL)],
  ])('who is signed in at %s', (_when, turn, fault) => {
    it.each([
      ['a step', ({ flow }: App) => flow.back()],
      [
        'a refusal',
        ({ flow }: App) => {
          flow.change('consent', 'consent_count');
          flow.choose('consent_count', 'no');
          return flow.next();
        },
      ],
      [
        'Save',
        ({ flow }: App) => {
          flow.type('head_name', 'Sample');
          return flow.save();
        },
      ],
    ])('sees nothing of %s that was under way', async (_what, begin) => {
      const phone = new PhoneFolder();
      const app = await appOn(phone);
      const { flow, signedIn } = app;
      await fillUpTo(app, 'review');
      const { store: bina } = await appOn(phone, BINA);
      let writes = 0;
      let closed: unknown = null;
      phone.fault = (step) => {
        if (WRITING.test(step) && ++writes === turn) {
          signedIn.store = bina;
          flow.followMember();
          closed = flow.state();
        }
        fault(step);
      };
      await begin(app);
      await quiet();
      expect(closed).toMatchObject({ stage: 'closed' });
      expect(flow.state()).toBe(closed);
    });
  });

  it('opens nothing while nobody is in', async () => {
    const { flow, signedIn } = await appOn(new PhoneFolder());
    signedIn.store = null;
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
    expect(taken.step).toHaveLength(4);
    expect(taken.save).toHaveLength(1);
  });
});
