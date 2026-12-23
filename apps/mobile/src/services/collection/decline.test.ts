/** @jest-environment node */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { ANNA, BINA, openStoreOn, rowsIn } from '@/services/record-store/testing';
import { RecordStoreError } from '@/services/record-store/trouble';
import { failing, PhoneFolder } from '@/storage/node/phone';

import {
  appOn,
  familyOf,
  fillPage,
  fillUpTo,
  HERE,
  lastSaved,
  openNewest,
  problemsOf,
  quiet,
  THERE,
  type App,
  type Family,
} from './testing';

const FAMILY = familyOf(5);
/** Another one, which says nothing that the first one says. */
const NEIGHBOURS: Family = {
  household: { ...familyOf(1).household, head_name: 'Sample', mobile: '0987654321' },
  people: familyOf(1).people,
};
const WRITING = /: (INSERT|UPDATE|DELETE)/;
const FULL = failing(WRITING, 13);
const BROKEN = failing(WRITING, 10);
const WORKING = () => undefined;
const HOUR_MS = 60 * 60 * 1000;
const count = ({ village_id: villageId }: typeof HERE, counted = 1) => ({
  villageId,
  count: counted,
});

/** What this family has typed, and how it would stand in a file. */
const WORDS: readonly string[] = [FAMILY.household, ...FAMILY.people].flatMap(
  ({ head_name: head, mobile, name, own_mobile: own }) =>
    [head, mobile, name, own].filter((word) => typeof word === 'string'),
);

/** Which of these stand anywhere in the files of the phone: databases, logs and all else. */
function foundOn({ folder }: PhoneFolder, words: readonly string[]): string[] {
  const files = readdirSync(folder).map((name) => readFileSync(join(folder, name)));
  return words.filter((word) => files.some((bytes) => bytes.includes(Buffer.from(word, 'utf8'))));
}

/** The unfinished forms of a member as they stand on the storage, and whom they have counted. */
async function keptOn(phone: PhoneFolder, memberId = ANNA) {
  const { member, store } = await openStoreOn(phone.twin(), memberId);
  return { drafts: await rowsIn(member, 'draft'), counted: await store.declinedTally() };
}
const ALL_GONE = { drafts: [], counted: [count(HERE)] };

/** Where the form stands when the family says No. */
const MOMENTS = {
  'on the notice': (app: App) => fillUpTo(app, 'consent', FAMILY),
  async 'after a yes to both questions'(app: App) {
    await fillUpTo(app, 'consent', FAMILY);
    fillPage(app.flow, FAMILY);
  },
  async 'when everything is answered'(app: App) {
    await fillUpTo(app, 'review', FAMILY);
    app.flow.change('consent', 'consent_count');
  },
};
type Moment = keyof typeof MOMENTS;
const EVERYTHING: Moment = 'when everything is answered';

/** A phone with a saved household, whose village it knows, and a family that has just said No. */
async function refused(moment: Moment = EVERYTHING) {
  const phone = new PhoneFolder();
  const app = await appOn(phone);
  await fillUpTo(app, 'review', NEIGHBOURS);
  await app.flow.save();
  app.world.now = new Date(app.world.now.getTime() + HOUR_MS);
  await app.flow.startNew();
  await MOMENTS[moment](app);
  app.flow.answer('consent_count', 'no');
  await quiet();
  return { ...app, phone };
}
/** The same, on the page that asks for the village. */
async function asked(moment?: Moment) {
  const app = await refused(moment);
  await app.flow.next();
  expect(app.flow.state()).toMatchObject({ stage: 'declining', trouble: null, place: HERE });
  return app;
}

/** Back as often as there are pages, or until something else than the form stands there. */
async function backOut({ flow }: App) {
  for (let page = 0; flow.state().stage === 'form' && page < 12; page += 1) {
    flow.back();
    await quiet();
  }
}

afterEach(() => jest.restoreAllMocks());

describe.each(Object.keys(MOMENTS) as Moment[])('a family that says No %s', (moment) => {
  it('goes when the village is confirmed, and one more is counted there', async () => {
    const { flow, store, phone } = await asked(moment);
    // Until then nothing has gone, and nobody is counted.
    expect(await keptOn(phone)).toMatchObject({ drafts: [{}], counted: [] });
    await flow.decline(HERE.village_id);
    expect(flow.state()).toMatchObject({ stage: 'closed', isDeclined: true, trouble: null });
    expect(await keptOn(phone)).toEqual(ALL_GONE);
    expect(await store.listRecords()).toHaveLength(1);
    // The next form is a new one, and the notice about this family goes.
    await flow.start();
    expect(flow.state()).toMatchObject({ page: 'meeting', atHome: null, isDeclined: false });
  });

  it('leaves no word in any file, in what the form still holds, or in the log', async () => {
    const said: unknown[] = [];
    for (const name of ['log', 'info', 'warn', 'error', 'debug'] as const) {
      jest.spyOn(console, name).mockImplementation((...words) => void said.push(words));
    }
    const { flow, store, phone } = await asked(moment);
    const [{ recordId = '' } = {}] = await store.listDrafts();
    const words = [...WORDS, recordId, ...flow.state().persons.map(({ id }) => id)];
    // The search finds what is there.
    expect(foundOn(phone, words)).toEqual(moment === EVERYTHING ? words : [recordId]);
    await flow.decline(HERE.village_id);
    expect(foundOn(phone, words)).toEqual([]);
    const held = JSON.stringify(flow.state());
    expect([...words, 'consent_count'].filter((word) => held.includes(word))).toEqual([]);
    expect(said).toEqual([]);
  });

  it('goes the same way where the member leaves the form with Back', async () => {
    const app = await refused(moment);
    await backOut(app);
    expect(app.flow.state()).toMatchObject({ stage: 'declining', page: 'consent' });
    expect(await keptOn(app.phone)).toMatchObject({ drafts: [{}], counted: [] });
    await app.flow.decline(HERE.village_id);
    expect(app.flow.state()).toMatchObject({ stage: 'closed', isDeclined: true });
    expect(await keptOn(app.phone)).toEqual(ALL_GONE);
  });
});

describe('the page that asks for the village', () => {
  it('counts the family where the member says, and tells its draft nothing of that', async () => {
    const { flow, store } = await asked();
    const updates = jest.spyOn(store, 'putPlace');
    await flow.decline(THERE.village_id);
    expect(await store.declinedTally()).toEqual([count(THERE)]);
    expect(updates).not.toHaveBeenCalled();
    // A village that was only counted in is not where the member was last.
    await flow.start();
    expect(flow.state().place).toEqual(HERE);
  });

  it('knows no village on a phone that has none yet', async () => {
    const app = await appOn(new PhoneFolder());
    await fillUpTo(app, 'consent', FAMILY);
    app.flow.answer('consent_count', 'no');
    await app.flow.next();
    expect(app.flow.state()).toMatchObject({ stage: 'declining', place: null });
  });

  it.each(Object.keys(MOMENTS) as Moment[])(
    'leads back to the notice with nothing changed, %s',
    async (moment) => {
      const { flow, phone } = await refused(moment);
      const [stood, before] = [flow.state(), await keptOn(phone)];
      await flow.next();
      flow.back();
      await quiet();
      const look = { at: 'consent_count', person: null };
      expect(flow.state()).toEqual({ ...stood, look });
      expect(await keptOn(phone)).toEqual(before);
    },
  );

  it('is passed once on the way out, and then the household stays unfinished', async () => {
    const app = await refused();
    const { flow, store, phone } = app;
    await backOut(app);
    expect(flow.state().stage).toBe('declining');
    flow.back();
    await backOut(app);
    expect(flow.state()).toMatchObject({ stage: 'closed', isDeclined: false });
    expect(await keptOn(phone)).toMatchObject({ drafts: [{}], counted: [] });
    // The No is not on the phone, and neither is the yes from before it.
    expect((await store.listDrafts())[0]?.answers['consent_count']).toBeNull();
    await openNewest(flow);
    await fillUpTo(app, 'consent');
    await flow.next();
    expect(problemsOf(flow)).toEqual([['consent_count', null, 'mandatory_missing']]);
    // Another No is asked about again.
    flow.answer('consent_count', 'no');
    await backOut(app);
    expect(flow.state().stage).toBe('declining');
  });

  it('is passed again where the family has agreed meanwhile, and then says No again', async () => {
    const app = await asked();
    app.flow.back();
    app.flow.answer('consent_count', 'yes');
    app.flow.answer('consent_count', 'no');
    await backOut(app);
    expect(app.flow.state()).toMatchObject({ stage: 'declining', page: 'consent' });
  });

  it('comes also where Next was on its way to another page when the member left', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow } = app;
    await fillUpTo(app, 'members');
    fillPage(flow, FAMILY);
    flow.answer('consent_count', 'no');
    await Promise.all([flow.close(), flow.next()]);
    await quiet();
    expect(flow.state()).toMatchObject({ stage: 'declining', page: 'consent', trouble: null });
  });

  it('lets a family that has changed its mind again be saved, and counts nobody', async () => {
    const { flow, store } = await asked();
    flow.back();
    flow.answer('consent_count', 'yes');
    await flow.next();
    expect(flow.state()).toMatchObject({ page: 'review', isChanging: false });
    await flow.save();
    expect(flow.state().stage).toBe('saved');
    expect((await lastSaved(store)).answers).toMatchObject({ consent_count: 'yes' });
    expect(await store.declinedTally()).toEqual([]);
  });
});

/** What a finger can do beside Confirm, while something is written or was not. */
const TAPS: readonly [string, (app: App) => unknown][] = [
  ['the other answer', ({ flow }) => flow.answer('consent_count', 'yes')],
  ['the second answer', ({ flow }) => flow.answer('consent_contact', 'yes')],
  ['a letter', ({ flow }) => flow.answer('head_name', 'S')],
  ['another meeting place', ({ flow }) => flow.meetAt('no')],
  ['a place', ({ flow }) => flow.choosePlace(THERE)],
  ['one more person', ({ flow }) => flow.addPerson()],
  ['Next', ({ flow }) => flow.next()],
  ['Save', ({ flow }) => flow.save()],
  ['a row of Review', ({ flow }) => flow.change('household', 'mobile')],
  ['Add household', ({ flow }) => flow.start()],
  ['a new form', ({ flow }) => flow.startNew()],
];

describe('a family that has said No', () => {
  it.each(TAPS)(
    'is not brought back by %s, whenever that comes and whatever the phone does',
    async (_, tap) => {
      for (const fault of [WORKING, FULL]) {
        const app = await refused();
        const { flow, store, phone } = app;
        const going = flow.next();
        // While the last answers are written, on the page itself, while the family goes, and after.
        tap(app);
        await going;
        tap(app);
        await quiet();
        const stood = flow.state();
        expect(stood).toMatchObject({ stage: 'declining', trouble: null });
        const writes = (['updateDraft', 'putPlace', 'putProgress', 'createDraft'] as const).map(
          (name) => jest.spyOn(store, name),
        );
        phone.fault = fault;
        const declining = flow.decline(HERE.village_id);
        tap(app);
        await declining;
        if (fault !== WORKING) {
          const trouble = { at: 'decline', isFull: true };
          expect(flow.state()).toEqual({ ...stood, trouble });
          tap(app);
          await quiet();
          phone.fault = WORKING;
          await flow.tryAgain();
        }
        expect(flow.state()).toMatchObject({ stage: 'closed', isDeclined: true, trouble: null });
        await quiet();
        writes.forEach((write) => expect(write).not.toHaveBeenCalled());
        expect(await keptOn(phone)).toEqual(ALL_GONE);
      }
    },
  );

  it('is counted once, however often Confirm is tapped', async () => {
    const { flow, phone } = await asked();
    const taps = [1, 2, 3].map(() => flow.decline(HERE.village_id));
    flow.back();
    await Promise.all(taps);
    await flow.decline(THERE.village_id);
    expect(flow.state()).toMatchObject({ stage: 'closed', isDeclined: true });
    expect(await keptOn(phone)).toEqual(ALL_GONE);
  });

  it('goes where Confirm is tapped before the last answer is written', async () => {
    const { flow, phone } = await refused();
    flow.answer('consent_contact', 'no');
    const going = flow.next();
    await flow.decline(HERE.village_id);
    await going;
    expect(flow.state()).toMatchObject({ stage: 'closed', isDeclined: true, trouble: null });
    expect(await keptOn(phone)).toEqual(ALL_GONE);
  });

  it('stays while neither can be written, and goes when Confirm is tried again', async () => {
    const { flow, phone } = await refused();
    const before = await keptOn(phone);
    phone.fault = FULL;
    flow.answer('consent_contact', 'no');
    const going = flow.next();
    await flow.decline(HERE.village_id);
    await going;
    const trouble = { at: 'decline', isFull: true };
    expect(flow.state()).toMatchObject({ stage: 'declining', trouble });
    expect(await keptOn(phone)).toEqual(before);
    phone.fault = WORKING;
    await flow.tryAgain();
    expect(flow.state()).toMatchObject({ stage: 'closed', isDeclined: true, trouble: null });
    expect(await keptOn(phone)).toEqual(ALL_GONE);
  });

  it('is counted once for each of 20 families', async () => {
    const app = await asked('on the notice');
    for (let family = 1; family <= 20; family += 1) {
      await app.flow.decline(HERE.village_id);
      expect(await app.store.declinedTally()).toEqual([count(HERE, family)]);
      await fillUpTo(app, 'consent', FAMILY);
      app.flow.answer('consent_count', 'no');
      await app.flow.next();
    }
  });
});

describe('Save', () => {
  it('leads to the notice where a No stands, and the No is written nowhere', async () => {
    const { flow, store, phone } = await refused();
    // The member looks at the answers again, and presses Save.
    flow.back();
    await quiet();
    await flow.save();
    const look = { at: 'consent_count', person: null };
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'consent', look, isChanging: true });
    expect(await store.listRecords()).toHaveLength(1);

    // The phone dies here. What was a yes is no answer any more, and the question is asked.
    const later = await appOn(phone.twin());
    expect((await later.store.listDrafts())[0]?.answers['consent_count']).toBeNull();
    await openNewest(later.flow);
    expect(later.flow.state()).toMatchObject({ page: 'consent', look, isChanging: false });
    await later.flow.next();
    expect(problemsOf(later.flow)).toEqual([['consent_count', null, 'mandatory_missing']]);
  });

  it('leads to the question also where only the store sees that the yes is missing', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, store } = app;
    await fillUpTo(app, 'review', FAMILY);
    jest.spyOn(store, 'save').mockRejectedValueOnce(new RecordStoreError('consent_missing'));
    await flow.save();
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'consent', trouble: null });
    expect(problemsOf(flow)).toEqual([['consent_count', null, 'mandatory_missing']]);
    flow.answer('consent_count', 'yes');
    await flow.next();
    await flow.save();
    expect(flow.state().stage).toBe('saved');
  });
});

describe('a household that was saved', () => {
  it('keeps what its family said to the notice while it is changed', async () => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    const { flow, store } = app;
    await fillUpTo(app, 'review', FAMILY);
    const [draft] = await rowsIn((await openStoreOn(phone.twin())).member, 'draft');
    await flow.save();
    // As a later build opens it: its answers as a draft again, to be changed (S16).
    const { member } = await openStoreOn(phone);
    const { answers: said = '{}', record_id: id = '' } = draft as Record<string, string>;
    await member.database.write((transaction) =>
      transaction.run(
        `INSERT INTO draft (record_id, base_rev, form_version, step, answers, created_at, updated_at)
         VALUES (?, 1, 1, 'review', ?, 't', 't')`,
        id,
        said,
      ),
    );
    await openNewest(flow);
    const [stood, before] = [flow.state(), await keptOn(phone)];
    expect(stood).toMatchObject({ page: 'review', answers: { consent_count: 'yes' } });
    flow.answer('consent_count', 'no');
    flow.answer('consent_contact', 'yes');
    expect(flow.state()).toBe(stood);
    await flow.close();
    expect(flow.state().stage).toBe('closed');
    expect(await keptOn(phone)).toEqual(before);
    expect(await store.listRecords()).toHaveLength(1);
    // Everything else can be changed.
    await openNewest(flow);
    flow.answer('ration_card', 'apl');
    expect(flow.state().answers).toMatchObject({ ration_card: 'apl' });
  });
});

describe('a phone that cannot write', () => {
  it.each([
    ['full', FULL, true],
    ['broken', BROKEN, false],
  ])(
    'and is %s keeps the family as it is, says so, and counts it when it can',
    async (_how, fault, isFull) => {
      const { flow, phone } = await asked();
      const before = await keptOn(phone);
      const stood = flow.state();
      phone.fault = fault;
      await flow.decline(THERE.village_id);
      await flow.tryAgain();
      expect(flow.state()).toEqual({ ...stood, trouble: { at: 'decline', isFull } });
      expect(await keptOn(phone)).toEqual(before);
      // Back leads to the village, which is not forgotten, and not out of the form.
      flow.back();
      expect(flow.state()).toEqual(stood);
      await flow.decline(THERE.village_id);
      phone.fault = WORKING;
      await flow.tryAgain();
      expect(flow.state()).toMatchObject({ stage: 'closed', isDeclined: true, trouble: null });
      expect(await keptOn(phone)).toEqual({ drafts: [], counted: [count(THERE)] });
    },
  );

  it('counts the family in the village that was confirmed last, when it is tried again', async () => {
    const { flow, phone } = await asked();
    phone.fault = BROKEN;
    await flow.decline(THERE.village_id);
    // The member looks again, and it was the other one.
    flow.back();
    await flow.decline(HERE.village_id);
    phone.fault = WORKING;
    await flow.tryAgain();
    expect(await keptOn(phone)).toEqual(ALL_GONE);
  });

  it('does not do later what it could not do while the family had said No', async () => {
    const { flow, store, phone } = await asked();
    phone.fault = BROKEN;
    await flow.decline(HERE.village_id);
    phone.fault = WORKING;
    // The member goes back, and the family agrees after all.
    flow.back();
    flow.back();
    flow.answer('consent_count', 'yes');
    await flow.tryAgain();
    await flow.next();
    await flow.save();
    expect(flow.state().stage).toBe('saved');
    expect(await store.declinedTally()).toEqual([]);
    expect((await lastSaved(store)).answers).toMatchObject({ mobile: FAMILY.household['mobile'] });
  });

  it('says that the last answer is not kept, and asks for the village when it is', async () => {
    const { flow, phone } = await refused('on the notice');
    phone.fault = FULL;
    flow.answer('consent_contact', 'no');
    await flow.next();
    const trouble = { at: 'answer', isFull: true };
    expect(flow.state()).toMatchObject({ stage: 'declining', page: 'consent', trouble });
    phone.fault = WORKING;
    await flow.tryAgain();
    expect(flow.state()).toMatchObject({ stage: 'declining', trouble: null });
  });

  it('lets the member leave where the No itself is not kept', async () => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    const { flow } = app;
    await fillUpTo(app, 'review', FAMILY);
    flow.change('consent', 'consent_count');
    const before = await keptOn(phone);
    phone.fault = BROKEN;
    flow.answer('consent_count', 'no');
    await flow.next();
    expect(flow.state()).toMatchObject({ stage: 'declining', trouble: { at: 'answer' } });
    flow.back();
    await quiet();
    expect(flow.state()).toMatchObject({ stage: 'closed', isDeclined: false, trouble: null });
    expect(await keptOn(phone)).toEqual(before);
  });

  it('lets the member leave, and has the household among the unfinished ones', async () => {
    const app = await asked();
    const { flow, phone, store } = app;
    phone.fault = BROKEN;
    await flow.decline(HERE.village_id);
    for (let taps = 0; flow.state().stage !== 'closed' && taps < 5; taps += 1) {
      flow.back();
      await quiet();
    }
    expect(flow.state()).toMatchObject({ stage: 'closed', isDeclined: false });
    phone.fault = WORKING;
    expect(await store.listDrafts()).toHaveLength(1);
    await openNewest(flow);
    expect(flow.state()).toMatchObject({ stage: 'form', answers: { consent_count: null } });
  });
});

describe('another member', () => {
  it('who signs in while the village is asked sees nothing of the family, which stays', async () => {
    const { flow, world, phone } = await asked();
    const before = await keptOn(phone);
    const { store: bina } = await appOn(phone, BINA);
    world.store = bina;
    flow.followMember();
    const nothing = { stage: 'closed', isDeclined: false, trouble: null, persons: [], drafts: [] };
    expect(flow.state()).toMatchObject(nothing);
    await flow.decline(HERE.village_id);
    expect(flow.state()).toMatchObject(nothing);
    expect(await keptOn(phone)).toEqual(before);
    expect(await keptOn(phone, BINA)).toEqual({ drafts: [], counted: [] });
  });

  it('who signs in while Confirm waits for the last answer ends it: the family stays, uncounted', async () => {
    const { flow, world, phone } = await refused();
    const { store: bina } = await appOn(phone, BINA);
    let closed: unknown = null;
    phone.fault = (step) => {
      if (closed !== null || !WRITING.test(step)) return;
      world.store = bina;
      flow.followMember();
      closed = flow.state();
    };
    flow.answer('consent_contact', 'no');
    const going = flow.next();
    await flow.decline(HERE.village_id);
    await going;
    phone.fault = WORKING;
    expect(closed).toMatchObject({ stage: 'closed', isDeclined: false, trouble: null });
    expect(flow.state()).toBe(closed);
    expect(await keptOn(phone)).toMatchObject({ drafts: [{}], counted: [] });
    expect(await keptOn(phone, BINA)).toEqual({ drafts: [], counted: [] });
  });

  it.each([
    ['works', WORKING, ALL_GONE],
    ['fails', BROKEN, null],
  ])(
    'who signs in while a decline that %s is written is told nothing of it',
    async (_, fault, left) => {
      const { flow, world, phone } = await asked();
      const before = await keptOn(phone);
      const { store: bina } = await appOn(phone, BINA);
      let closed: unknown = null;
      phone.fault = (step) => {
        if (closed === null && WRITING.test(step)) {
          world.store = bina;
          flow.followMember();
          closed = flow.state();
        }
        fault(step);
      };
      await flow.decline(HERE.village_id);
      phone.fault = WORKING;
      expect(closed).toMatchObject({ stage: 'closed', isDeclined: false, trouble: null });
      expect(flow.state()).toBe(closed);
      // It is the family of the member before, and is counted in their file alone.
      expect(await keptOn(phone)).toEqual(left ?? before);
      expect(await keptOn(phone, BINA)).toEqual({ drafts: [], counted: [] });
      // Whoever is here now is not held up by it.
      await flow.start();
      flow.meetAt('yes');
      await flow.next();
      expect(flow.state()).toMatchObject({ stage: 'form', page: 'consent', trouble: null });
    },
  );
});

describe('a confirmed village', () => {
  it.each<[string, (app: App) => Promise<unknown>]>([
    ['on the notice', (app) => fillUpTo(app, 'consent', FAMILY)],
    ['on Review', (app) => fillUpTo(app, 'review', FAMILY)],
    [
      'in the list',
      async (app) => (await fillUpTo(app, 'place'), await app.flow.close(), app.flow.start()),
    ],
    [
      'after a No that was taken back',
      async (app) => {
        await fillUpTo(app, 'consent', FAMILY);
        app.flow.answer('consent_count', 'no');
        await app.flow.next();
        app.flow.back();
      },
    ],
  ])('takes no family away that nobody was asked about: %s', async (_where, stand) => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    await stand(app);
    const [stood, before] = [app.flow.state(), await keptOn(phone)];
    await app.flow.decline(HERE.village_id);
    expect(app.flow.state()).toBe(stood);
    expect(before.drafts).toHaveLength(1);
    expect(await keptOn(phone)).toEqual(before);
  });
});
