/** @jest-environment node */
import { PhoneFolder } from '@/storage/node/phone';

import type { Page } from './pages';
import {
  answerFor,
  appOn,
  contentOf,
  familyOf,
  fillPage,
  fillUpTo,
  openNewest,
  quiet,
  type App,
} from './testing';

const FAMILY = familyOf(5);
const idAt = ({ flow }: App, at: number) => flow.state().persons[at]?.id ?? '';

/** What stands before the member. */
function found({ flow }: App) {
  const { page, atHome, place, answers, persons } = flow.state();
  return { page, atHome, place, answers, persons };
}
/** The app is started again on what is on the storage, and the form is opened. */
async function openedAgain(phone: PhoneFolder): Promise<App> {
  const app = await appOn(phone);
  await openNewest(app.flow);
  return app;
}

/** Three cards with the head's done; the second person has a name, and nobody has touched the third. */
function threeCards({ flow, ...app }: App) {
  flow.setPeople(3);
  answerFor(flow, idAt({ flow, ...app }, 0), FAMILY.people[0] ?? {});
  flow.answer('name', 'Sample', idAt({ flow, ...app }, 1));
}

interface Moment {
  readonly page: Page;
  readonly before?: (app: App) => void;
  readonly act: (app: App) => unknown;
}
const MOMENTS: Readonly<Record<string, Moment>> = {
  'the first letters of the name of the head': {
    page: 'household',
    act({ flow }) {
      flow.answer('head_name', 'Sam');
      flow.leaveField('head_name');
    },
  },
  'another name for the head, on the page of the household': {
    page: 'members',
    before: ({ flow }) => flow.back(),
    act({ flow }) {
      flow.answer('head_name', 'Another sample');
      flow.leaveField('head_name');
    },
  },
  'the number of people raised': { page: 'members', act: ({ flow }) => flow.setPeople(4) },
  'the number of people lowered': {
    page: 'members',
    before: threeCards,
    act: ({ flow }) => flow.setPeople(1),
  },
  'one more person': { page: 'members', act: ({ flow }) => flow.addPerson() },
  'a person removed': {
    page: 'members',
    before: threeCards,
    act: (app) => app.flow.removePerson(idAt(app, 1)),
  },
  'a relation, with the gender that follows it': {
    page: 'members',
    before: threeCards,
    act: (app) => app.flow.answer('relation', 'son', idAt(app, 2)),
  },
  'an answer that a member types': {
    page: 'members',
    before: threeCards,
    act(app) {
      app.flow.answer('birth', { age: 41 }, idAt(app, 1));
      app.flow.leaveField('birth', idAt(app, 1));
    },
  },
  'the page of who answers, with the head chosen': {
    page: 'members',
    before: ({ flow }) => fillPage(flow, familyOf(1)),
    act: ({ flow }) => flow.next(),
  },
  'somebody else who answers': {
    page: 'respondent',
    act: (app) => app.flow.answer('respondent', idAt(app, 1)),
  },
};

/** Dies at one step of the storage, counted from here. Says how many there were. */
function dying(phone: PhoneFolder, at: number): () => number {
  let step = -1;
  phone.fault = () => {
    step += 1;
    if (step === at) phone.kill();
  };
  return () => {
    phone.fault = () => undefined;
    return step + 1;
  };
}

it.each(Object.entries(MOMENTS))(
  'a phone that dies during %s holds all of it or nothing, and all before it',
  async (_what, { page, before, act }) => {
    const prepared = new PhoneFolder();
    const app = await appOn(prepared);
    await fillUpTo(app, page, FAMILY);
    before?.(app);
    await quiet();

    /** The act on a phone in the same state. */
    const dyingAt = async (at: number) => {
      const phone = prepared.twin();
      const now = await openedAgain(phone);
      const stood = found(now);
      const steps = dying(phone, at);
      await act(now);
      await quiet();
      const made = found(now);
      return { steps: steps(), stood, made, later: found(await openedAgain(phone)) };
    };

    const whole = await dyingAt(Infinity);
    expect(whole.later).toEqual(whole.made);
    expect(whole.later).not.toEqual(whole.stood);
    expect(whole.steps).toBeGreaterThan(3);
    for (let at = 0; at < whole.steps; at += 1) {
      const { stood, made, later } = await dyingAt(at);
      // The act that leads to another page shows it only when that is written.
      expect([stood, made, whole.made]).toContainEqual(later);
    }
  },
);

it('a phone that dies during Save holds the draft or the household, with everybody in it', async () => {
  const prepared = new PhoneFolder();
  await fillUpTo(await appOn(prepared), 'review', FAMILY);
  const savedAt = async (at: number) => {
    const phone = prepared.twin();
    const now = await openedAgain(phone);
    const stood = found(now);
    const steps = dying(phone, at);
    await now.flow.save();
    await quiet();
    const taken = steps();
    const { store, flow } = await appOn(phone);
    const [records, drafts] = [await store.listRecords(), await store.listDrafts()];
    expect(records.length + drafts.length).toBe(1);
    if (records.length === 0) {
      await openNewest(flow);
      expect(found({ ...now, flow })).toEqual(stood);
      await flow.save();
      expect(flow.state().stage).toBe('saved');
    }
    const [record] = await store.listRecords();
    const { persons, answers, place } = await contentOf(store, record?.id ?? '');
    expect(persons.map(({ id }) => id)).toEqual(stood.persons.map(({ id }) => id));
    expect([await store.lastPlace(), await store.lastSubCommunity()]).toEqual([
      place,
      answers['sub_community'],
    ]);
    return { steps: taken, wasSaved: records.length === 1 };
  };
  const whole = await savedAt(Infinity);
  expect(whole.wasSaved).toBe(true);
  const ends: boolean[] = [];
  for (let at = 0; at < whole.steps; at += 1) ends.push((await savedAt(at)).wasSaved);
  // The draft, up to one moment, and the household from then on.
  expect(ends).toEqual([...ends].sort((a, b) => Number(a) - Number(b)));
  expect(new Set(ends)).toEqual(new Set([false, true]));
});

it('a draft of Phase 1 has one head after every opening that was cut off', async () => {
  const prepared = new PhoneFolder();
  const { store: before } = await appOn(prepared);
  const { recordId } = await before.createDraft(1, 'household');
  await before.putProgress(recordId, { atHome: 'yes' });
  await before.putAnswer(recordId, null, 'mobile', '0123456789');
  await before.putAnswer(recordId, null, 'head_name', 'Sample');
  const openedAt = async (at: number) => {
    const phone = prepared.twin();
    const now = await appOn(phone);
    const steps = dying(phone, at);
    await openNewest(now.flow);
    await quiet();
    const taken = steps();
    await openedAgain(phone);
    await quiet();
    const [draft] = await (await appOn(phone)).store.listDrafts();
    expect(draft?.answers).toEqual({ mobile: '0123456789' });
    expect(draft?.persons.map(({ answers }) => answers)).toEqual([
      { name: 'Sample', relation: 'head', lives_where: 'here' },
    ]);
    return taken;
  };
  const steps = await openedAt(Infinity);
  expect(steps).toBeGreaterThan(5);
  for (let at = 0; at < steps; at += 1) await openedAt(at);
});
