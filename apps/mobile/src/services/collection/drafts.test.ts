/** @jest-environment node */
import { VERSION_1, VERSION_2 } from '@/services/form-engine/testing';
import { placeOf } from '@/services/places/place';
import { ANNA, BINA, openStoreOn, rowsIn } from '@/services/record-store/testing';
import { RecordStoreError } from '@/services/record-store/trouble';
import { failing, PhoneFolder } from '@/storage/node/phone';

import { appOn, familyOf, fillUpTo, HERE, lastSaved, quiet, THERE, type App } from './testing';

const FAMILY = familyOf(5);
const { head_name: HEAD } = FAMILY.household;
const WRITING = /: (INSERT|UPDATE|DELETE)/;
const DAY_MS = 24 * 60 * 60 * 1000;
const WORKING = () => undefined;

/** The unfinished households of a member, byte for byte as they stand on the storage. */
async function rowsOn(phone: PhoneFolder, memberId = ANNA) {
  const { member } = await openStoreOn(phone.twin(), memberId);
  return rowsIn(member, 'draft');
}
const idsOn = async (phone: PhoneFolder) =>
  (await rowsOn(phone)).map(({ record_id: id }) => String(id));

/**
 * Three unfinished households, an hour apart: with a family at Review, with a name alone, and one
 * of which nothing is known but where it is met. Gives their IDs, the newest first.
 */
async function threeOn(phone = new PhoneFolder()) {
  const app = await appOn(phone);
  const { flow, store, world } = app;
  const later = (hours: number) => {
    world.now = new Date(world.now.getTime() + hours * 60 * 60 * 1000);
  };
  await fillUpTo(app, 'review', FAMILY);
  await flow.close();
  later(1);
  await flow.startNew();
  flow.choosePlace(THERE);
  await fillUpTo(app, 'household');
  flow.answer('head_name', ' Sample  name ');
  await flow.close();
  later(1);
  await flow.startNew();
  flow.meetAt('no');
  await flow.close();
  const ids = (await store.listDrafts()).map(({ recordId }) => recordId);
  expect(ids).toHaveLength(3);
  return { ...app, phone, ids: ids as [string, string, string], later };
}
/** The same, with the list open. */
async function listed() {
  const app = await threeOn();
  await app.flow.start();
  expect(app.flow.state()).toMatchObject({ stage: 'choose', trouble: null });
  return app;
}
const shown = ({ flow }: App) => flow.state().drafts.map(({ id }) => id);

describe('Add household', () => {
  it('opens a new form at once where nothing is unfinished', async () => {
    const { flow, store } = await appOn(new PhoneFolder());
    const stages = new Set<string>();
    flow.subscribe(() => stages.add(flow.state().stage));
    await flow.start();
    expect([...stages]).toEqual(['opening', 'form']);
    expect(flow.state()).toMatchObject({ page: 'meeting', atHome: null, drafts: [] });
    expect(await store.listDrafts()).toHaveLength(1);
  });

  it('shows what is unfinished, the newest first, each with what is known of it', async () => {
    const { flow, ids } = await listed();
    const lines = flow.state().drafts;
    expect(lines.map(({ id }) => id)).toEqual(ids);
    const both = { isOld: false, isChange: false, canOpen: true, canDiscard: true };
    expect(lines).toEqual([
      {
        ...both,
        id: ids[0],
        headName: null,
        village: null,
        startedAt: '2027-03-08T07:46:03Z',
        changedAt: '2027-03-08T07:46:03Z',
        step: 1,
      },
      {
        ...both,
        id: ids[1],
        headName: 'Sample name',
        village: THERE.names,
        startedAt: '2027-03-08T06:46:03Z',
        changedAt: '2027-03-08T06:46:03Z',
        step: 3,
      },
      {
        ...both,
        id: ids[2],
        headName: HEAD,
        village: HERE.names,
        startedAt: '2027-03-08T05:46:03Z',
        changedAt: '2027-03-08T05:46:03Z',
        step: 5,
      },
    ]);
  });

  it('writes nothing to show them, and nothing to open one', async () => {
    const { flow, phone, ids } = await threeOn();
    const before = await rowsOn(phone);
    const written: string[] = [];
    phone.fault = (step) => void (/BEGIN|INSERT|UPDATE|DELETE/.test(step) && written.push(step));
    await flow.start();
    await flow.resume(ids[1]);
    expect(flow.state().stage).toBe('form');
    expect(written).toEqual([]);
    expect(await rowsOn(phone)).toEqual(before);
  });

  it('opens a new form beside them when the member asks for one', async () => {
    const { flow, phone, ids } = await listed();
    const before = await rowsOn(phone);
    await flow.startNew();
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'meeting', atHome: null });
    expect(flow.state().drafts).toEqual([]);
    const after = await rowsOn(phone);
    expect(after).toHaveLength(4);
    expect(after.slice(0, 3)).toEqual(before);
    expect(ids).not.toContain(after[3]?.['record_id']);
  });

  it('does not take a form for a household in which nothing was given', async () => {
    // The app is ended on the first page of a new form.
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    await app.flow.start();
    expect(await rowsOn(phone)).toHaveLength(1);
    const { flow } = await appOn(phone);
    await flow.start();
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'meeting' });
    expect(await rowsOn(phone)).toHaveLength(1);
  });

  it('leaves none behind where a new form could not be opened, and opens one when it is tried again', async () => {
    const { flow, phone } = await listed();
    // What the last family has answered cannot be read.
    phone.fault = failing(/FROM phone_status/);
    await flow.startNew();
    expect(flow.state()).toMatchObject({ stage: 'opening', trouble: { at: 'start' } });
    await flow.tryAgain();
    phone.fault = WORKING;
    expect(await rowsOn(phone)).toHaveLength(3);
    await flow.tryAgain();
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'meeting', trouble: null });
    expect(await rowsOn(phone)).toHaveLength(4);
  });

  it('shows such a form too where the phone cannot take it away', async () => {
    const phone = new PhoneFolder();
    await (await appOn(phone)).flow.start();
    const app = await appOn(phone);
    phone.fault = failing(WRITING);
    await app.flow.start();
    expect(app.flow.state()).toMatchObject({
      stage: 'choose',
      drafts: [{ headName: null, village: null, step: 1 }],
    });
    phone.fault = WORKING;
    await app.flow.resume(shown(app)[0] ?? '');
    expect(app.flow.state()).toMatchObject({ stage: 'form', page: 'meeting' });
  });
});

describe('an unfinished household that is chosen', () => {
  it('opens at its own step, with its own answers, and the others stay as they are', async () => {
    const { flow, phone, store, ids } = await listed();
    const before = await rowsOn(phone);
    await flow.resume(ids[1]);
    expect(flow.state()).toMatchObject({
      stage: 'form',
      page: 'household',
      look: { at: 'head_name', person: null },
      place: THERE,
      answers: { head_name: ' Sample  name ' },
      drafts: [],
    });
    await flow.close();
    await flow.start();
    await flow.resume(ids[2]);
    expect(flow.state()).toMatchObject({ page: 'review', place: HERE });
    expect(flow.state().persons).toHaveLength(5);
    await flow.save();
    expect((await lastSaved(store)).answers).toMatchObject({ head_name: HEAD });
    // The oldest one stands first on the storage. It is saved, and no other one has changed.
    expect(await rowsOn(phone)).toEqual(before.slice(1));
  });

  it('opens from wherever its ID is known, as from My entries', async () => {
    const { flow, ids } = await threeOn();
    expect(flow.state().stage).toBe('closed');
    await flow.resume(ids[2]);
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'review' });
  });

  it('leads to the list where it is not there any more', async () => {
    const app = await threeOn();
    await app.store.discardDraft(app.ids[0]);
    await app.flow.resume(app.ids[0]);
    expect(app.flow.state().stage).toBe('choose');
    expect(shown(app)).toEqual(app.ids.slice(1));
  });

  it('is on the form that it was begun on, whatever has started since', async () => {
    const app = await threeOn();
    const { flow, store, world, ids } = app;
    world.versions.push({
      versionNo: 2,
      status: 'published',
      startsAt: '2027-03-09T00:00:00Z',
      definition: VERSION_2,
    });
    world.now = new Date('2027-03-10T05:46:03Z');
    await flow.start();
    await flow.resume(ids[2]);
    expect(flow.state()).toMatchObject({ page: 'review', definition: VERSION_1 });
    await flow.save();
    expect((await lastSaved(store)).form_version).toBe(1);
    await flow.startNew();
    expect(flow.state().definition).toBe(VERSION_2);
  });
});

describe('an unfinished household on a form that this app cannot draw', () => {
  /** Begun by an app that knew version 9, before the two others. */
  async function withUnknown() {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    const { store, world } = app;
    const { recordId: unknown } = await store.createDraft(9, 'meeting');
    await store.putPlace(unknown, placeOf(HERE));
    await store.putProgress(unknown, { atHome: 'yes', step: 'of_a_later_app' });
    await store.putAnswer(unknown, null, 'head_name', 'Sample');
    await store.putAnswer(unknown, null, 'q900', 'yes');
    world.now = new Date(world.now.getTime() + DAY_MS);
    return { ...app, phone, unknown };
  }

  it('is shown for what it is, and can be neither opened nor given up', async () => {
    const { flow, phone, unknown } = await withUnknown();
    const before = await rowsOn(phone);
    await flow.start();
    const line = { id: unknown, headName: 'Sample', village: HERE.names, step: 1 };
    const { stage, drafts } = flow.state();
    expect(stage).toBe('choose');
    expect(drafts).toMatchObject([{ ...line, canOpen: false, canDiscard: false }]);
    await flow.resume(unknown);
    expect(flow.state()).toMatchObject({ stage: 'choose', drafts });
    await flow.discard(unknown);
    expect(flow.state()).toMatchObject({ stage: 'choose', drafts, trouble: null });
    expect(await rowsOn(phone)).toEqual(before);
  });

  it('keeps nobody from the next family, and stays as it is meanwhile', async () => {
    const app = await withUnknown();
    const { flow, phone, world } = app;
    const before = await rowsOn(phone);
    await flow.start();
    await flow.startNew();
    expect(flow.state()).toMatchObject({ stage: 'form', definition: VERSION_1 });
    await fillUpTo(app, 'review', FAMILY);
    await flow.save();
    expect(flow.state().stage).toBe('saved');
    expect(await rowsOn(phone)).toEqual(before);
    // An app that knows the version opens it.
    world.versions.push({
      versionNo: 9,
      status: 'published',
      startsAt: null,
      definition: { ...VERSION_2, version_no: 9 },
    });
    await flow.start();
    expect(flow.state().drafts).toMatchObject([{ canOpen: true, canDiscard: true }]);
  });
});

describe('the days that a household is unfinished', () => {
  it('are shown from the seventh on, and nothing is taken for them', async () => {
    const { flow, phone, world, ids } = await threeOn();
    const [before, begun] = [await rowsOn(phone), world.now.getTime()];
    const isOldAfter = async (ms: number) => {
      world.now = new Date(begun + ms);
      await flow.start();
      const { stage, drafts } = flow.state();
      expect([stage, drafts.map(({ id }) => id)]).toEqual(['choose', ids]);
      await flow.close();
      expect(await rowsOn(phone)).toEqual(before);
      return drafts.map(({ isOld }) => isOld);
    };
    // They were written in one after another, an hour apart.
    const HOUR_MS = DAY_MS / 24;
    expect(await isOldAfter(7 * DAY_MS - 2 * HOUR_MS - 1000)).toEqual([false, false, false]);
    expect(await isOldAfter(7 * DAY_MS - 2 * HOUR_MS)).toEqual([false, false, true]);
    expect(await isOldAfter(7 * DAY_MS - 1000)).toEqual([false, true, true]);
    for (const days of [7, 30, 365]) {
      expect(await isOldAfter(days * DAY_MS)).toEqual([true, true, true]);
    }
  });
});

describe('Discard', () => {
  it('takes the one household away that was asked about, and no other one', async () => {
    const app = await listed();
    const { flow, phone, store, ids } = app;
    const before = await rowsOn(phone);
    await flow.discard(ids[1]);
    expect(flow.state()).toMatchObject({ stage: 'choose', trouble: null });
    expect(shown(app)).toEqual([ids[0], ids[2]]);
    expect(await rowsOn(phone)).toEqual(before.filter(({ record_id: id }) => id !== ids[1]));
    // Nobody has declined.
    expect(await store.declinedTally()).toEqual([]);
    // And the others open as they stood.
    await flow.resume(ids[2]);
    expect(flow.state()).toMatchObject({ page: 'review' });
  });

  it('leads to a new form after the last one, as Add household does then', async () => {
    const { flow, phone, ids } = await listed();
    for (const id of ids) await flow.discard(id);
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'meeting', atHome: null });
    const left = await idsOn(phone);
    expect(left).toHaveLength(1);
    expect(ids).not.toContain(left[0]);
  });

  it('is not offered for a household that was saved, and the store would refuse it', async () => {
    const { flow, store, phone, ids } = await threeOn();
    await flow.resume(ids[2]);
    await flow.save();
    const [{ id: saved = '' } = {}] = await store.listRecords();
    await flow.close();
    // As a later build opens one: what the saved household says, to be changed (S16).
    const { member } = await openStoreOn(phone);
    await member.database.write((transaction) =>
      transaction.run(
        `INSERT INTO draft (record_id, base_rev, form_version, step, answers, created_at, updated_at)
         VALUES (?, 1, 1, 'review', '{"answers":{},"persons":[],"atHome":"yes"}',
           '2027-03-09T05:46:03Z', '2027-03-09T05:46:03Z')`,
        saved,
      ),
    );
    const before = await rowsOn(phone);
    await flow.start();
    const lines = flow.state().drafts;
    expect(lines.map(({ id, canOpen, canDiscard }) => [id, canOpen, canDiscard])).toEqual([
      [saved, true, false],
      [ids[0], true, true],
      [ids[1], true, true],
    ]);
    await flow.discard(saved);
    expect(flow.state().drafts).toBe(lines);
    await expect(store.discardDraft(saved)).rejects.toEqual(
      new RecordStoreError('has_saved_revision'),
    );
    expect(await rowsOn(phone)).toEqual(before);
  });

  it.each([
    ['full', 13, true],
    ['broken', 10, false],
  ])('takes nothing on a phone that is %s, and says so', async (_how, code, isFull) => {
    const { flow, phone, ids } = await listed();
    const [before, stood] = [await rowsOn(phone), flow.state()];
    phone.fault = failing(WRITING, code);
    await flow.discard(ids[0]);
    expect(flow.state()).toEqual({ ...stood, trouble: { at: 'discard', isFull } });
    expect(await rowsOn(phone)).toEqual(before);
    // Back leads to the list, as it was.
    flow.back();
    expect(flow.state()).toEqual(stood);
    await flow.discard(ids[1]);
    phone.fault = WORKING;
    await flow.tryAgain();
    expect(flow.state()).toMatchObject({ stage: 'choose', trouble: null });
    expect(await idsOn(phone)).toEqual([ids[2], ids[0]]);
  });
});

describe('one tap after another', () => {
  it.each<[string, (app: App, id: string) => Promise<unknown>, number]>([
    ['Start new', ({ flow }) => flow.startNew(), 4],
    ['Resume', ({ flow }, id) => flow.resume(id), 3],
    ['Discard', ({ flow }, id) => flow.discard(id), 2],
    ['Add household', ({ flow }) => flow.start(), 3],
  ])('is one tap on %s', async (_name, tap, left) => {
    const app = await listed();
    const { flow, phone, ids } = app;
    const create = jest.spyOn(app.store, 'createDraft');
    const discard = jest.spyOn(app.store, 'discardDraft');
    await Promise.all([tap(app, ids[1]), tap(app, ids[1]), tap(app, ids[1])]);
    await quiet();
    expect(await rowsOn(phone)).toHaveLength(left);
    expect(create).toHaveBeenCalledTimes(left === 4 ? 1 : 0);
    expect(discard).toHaveBeenCalledTimes(left === 2 ? 1 : 0);
    expect(flow.state().trouble).toBeNull();
  });

  it('does what was tapped first, and nothing else while that is done', async () => {
    const app = await listed();
    const { flow, phone, ids } = app;
    const discarding = flow.discard(ids[0]);
    void flow.resume(ids[1]);
    void flow.startNew();
    void flow.discard(ids[2]);
    flow.back();
    await discarding;
    await quiet();
    expect(flow.state().stage).toBe('choose');
    expect(shown(app)).toEqual(ids.slice(1));
    const opening = flow.resume(ids[1]);
    void flow.discard(ids[1]);
    void flow.startNew();
    flow.back();
    await opening;
    await quiet();
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'household' });
    expect(await idsOn(phone)).toEqual([ids[2], ids[1]]);
  });
});

describe('the list', () => {
  it('is left with Back, and everything stays', async () => {
    const { flow, phone } = await listed();
    const before = await rowsOn(phone);
    flow.back();
    await quiet();
    expect(flow.state()).toMatchObject({ stage: 'closed', drafts: [], isDeclined: false });
    expect(await rowsOn(phone)).toEqual(before);
  });

  it('that cannot be read says so, and a new form can be begun all the same', async () => {
    const app = await threeOn();
    const { flow, store, phone, ids } = app;
    const read = jest
      .spyOn(store, 'listDrafts')
      .mockRejectedValue(new RecordStoreError('storage_failed'));
    await flow.start();
    const trouble = { at: 'drafts', isFull: false };
    expect(flow.state()).toMatchObject({ stage: 'choose', drafts: [], trouble });
    await flow.tryAgain();
    expect(flow.state()).toMatchObject({ stage: 'choose', drafts: [], trouble });
    await flow.startNew();
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'meeting', trouble: null });
    flow.meetAt('yes');
    flow.back();
    await quiet();
    await flow.start();
    read.mockRestore();
    await flow.tryAgain();
    expect(flow.state()).toMatchObject({ stage: 'choose', trouble: null });
    expect(shown(app)).toHaveLength(4);
    expect(shown(app)).toEqual(expect.arrayContaining(ids));
    expect(await rowsOn(phone)).toHaveLength(4);
  });

  it('is left with Back where it could not be read', async () => {
    const { flow, store } = await threeOn();
    jest.spyOn(store, 'listDrafts').mockRejectedValue(new RecordStoreError('storage_failed'));
    await flow.start();
    flow.back();
    await quiet();
    expect(flow.state()).toMatchObject({ stage: 'closed', trouble: null });
  });

  it('says that a household could not be opened, and opens that one when it is tried again', async () => {
    const { flow, store, ids } = await listed();
    const read = jest
      .spyOn(store, 'lastSubCommunity')
      .mockRejectedValue(new RecordStoreError('storage_failed'));
    await flow.resume(ids[2]);
    // The words are not those of a new family that could not be started.
    expect(flow.state()).toMatchObject({
      stage: 'choose',
      trouble: { at: 'drafts', isFull: false },
    });
    read.mockRestore();
    await flow.tryAgain();
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'review', trouble: null });
  });
});

describe('another member', () => {
  const NOTHING = { stage: 'closed', drafts: [], trouble: null, persons: [], place: null };

  it('sees no unfinished household of the member before, and can take none away', async () => {
    const { flow, world, phone, ids } = await listed();
    const before = await rowsOn(phone);
    const { store: bina } = await appOn(phone, BINA);
    world.store = bina;
    flow.followMember();
    expect(flow.state()).toMatchObject(NOTHING);
    await flow.discard(ids[0]);
    await flow.resume(ids[0]);
    // Of that one Bina's phone knows nothing, so it opens what Add household opens.
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'meeting', persons: [] });
    expect(await rowsOn(phone)).toEqual(before);
    expect(await rowsOn(phone, BINA)).toHaveLength(1);
  });

  it.each<[string, (app: App, id: string) => Promise<unknown>]>([
    ['the list is read', ({ flow }) => flow.start()],
    ['a household is opened', ({ flow }, id) => flow.resume(id)],
  ])('who signs in while %s sees nothing of it', async (_what, begin) => {
    for (const fault of [WORKING, failing(/SELECT/)]) {
      const app = await threeOn();
      const { flow, world, phone, ids } = app;
      const { store: bina } = await appOn(phone, BINA);
      let isIn = false;
      phone.fault = (step) => {
        if (!isIn && /SELECT/.test(step)) {
          isIn = true;
          world.store = bina;
          flow.followMember();
        }
        fault(step);
      };
      await begin(app, ids[2]);
      phone.fault = WORKING;
      expect(isIn).toBe(true);
      expect(flow.state()).toMatchObject(NOTHING);
      await flow.start();
      expect(flow.state()).toMatchObject({ stage: 'form', page: 'meeting', persons: [] });
    }
  });

  it.each([
    ['works', WORKING, 2],
    ['fails', failing(WRITING), 3],
  ])('who signs in while a Discard that %s is written is told nothing', async (_, fault, left) => {
    const { flow, world, phone, ids } = await listed();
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
    await flow.discard(ids[0]);
    phone.fault = WORKING;
    expect(closed).toMatchObject(NOTHING);
    expect(flow.state()).toBe(closed);
    expect(await rowsOn(phone)).toHaveLength(left);
    expect(await rowsOn(phone, BINA)).toEqual([]);
  });
});
