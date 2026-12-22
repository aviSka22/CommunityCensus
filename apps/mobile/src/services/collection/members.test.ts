/** @jest-environment node */
import type { Answers, DraftPerson } from '@/services/record-store/types';
import { PhoneFolder } from '@/storage/node/phone';

import { MOST_PEOPLE } from './members';
import { leftOut } from './people';
import {
  answerFor,
  appOn,
  familyOf,
  fillUpTo,
  lastSaved,
  problemsOf,
  quiet,
  type App,
} from './testing';

/** At the cards, with the head and nobody else. */
async function atMembers() {
  const app = await appOn(new PhoneFolder());
  await fillUpTo(app, 'members');
  return app;
}
const idsOf = ({ flow }: App) => flow.state().persons.map(({ id }) => id);
const personAt = ({ flow }: App, at: number): DraftPerson => {
  const found = flow.state().persons[at];
  if (found === undefined) throw new Error(`There is no card ${at + 1}.`);
  return found;
};
const idAt = (app: App, at: number) => personAt(app, at).id;
/** What the storage holds of the people, once all is written down. */
async function kept({ store }: App): Promise<readonly DraftPerson[]> {
  await quiet();
  return (await store.listDrafts())[0]?.persons ?? [];
}
const GROWN_UP: Answers = {
  relation: 'other_relative',
  gender: 'other',
  birth: { age: 30 },
  marital_status: 'never_married',
  education: 'puc',
  work: 'own_farm',
};

describe('the number of people', () => {
  it('makes that many cards, the head first, and takes none that was touched', async () => {
    const app = await atMembers();
    const { flow } = app;
    const [head] = idsOf(app);
    flow.setPeople(5);
    const five = idsOf(app);
    expect(five).toHaveLength(5);
    expect(five[0]).toBe(head);
    // Persons 1 to 3 are entered: the third by one tap alone. The other two hold a preset only.
    flow.answer('name', 'Sample', five[1]);
    flow.answer('relation', 'son', five[2]);
    expect(personAt(app, 3).answers).toEqual({ lives_where: 'here' });
    flow.setPeople(2);
    expect(idsOf(app)).toEqual(five.slice(0, 3));
    // Nothing more goes, however often it is asked.
    flow.setPeople(1);
    expect(idsOf(app)).toEqual(five.slice(0, 3));
    expect(await kept(app)).toEqual(flow.state().persons);
    flow.removePerson(five[2] ?? '');
    expect(idsOf(app)).toEqual(five.slice(0, 2));
    expect(await kept(app)).toEqual(flow.state().persons);
  });

  it('follows each key that is typed', async () => {
    const app = await atMembers();
    for (const count of [5, 1, 12]) app.flow.setPeople(count);
    expect(idsOf(app)).toHaveLength(12);
    expect(new Set(idsOf(app)).size).toBe(12);
    expect(await kept(app)).toEqual(app.flow.state().persons);
  });

  it('is a whole number of people from 1 to 99', async () => {
    const app = await atMembers();
    app.flow.setPeople(3);
    for (const count of [0, -1, 1.5, NaN]) app.flow.setPeople(count);
    expect(idsOf(app)).toHaveLength(3);
    app.flow.setPeople(1000);
    expect(idsOf(app)).toHaveLength(MOST_PEOPLE);
    app.flow.addPerson();
    expect(idsOf(app)).toHaveLength(MOST_PEOPLE);
  });
});

describe('the cards', () => {
  it('stand open one at a time: on arrival the first unfinished one, and none when all are done', async () => {
    const app = await atMembers();
    const { flow } = app;
    expect(flow.state().openCard).toBe(idAt(app, 0));
    flow.setPeople(3);
    answerFor(flow, idAt(app, 0), familyOf(1).people[0] ?? {});
    flow.openCard(idAt(app, 2));
    expect(flow.state().openCard).toBe(idAt(app, 2));
    flow.setPeople(2);
    expect(flow.state().openCard).toBeNull();
    await flow.next();
    // The second one has no name.
    expect(flow.state()).toMatchObject({
      page: 'members',
      openCard: idAt(app, 1),
      look: { at: 'name', person: idAt(app, 1) },
    });
    flow.addPerson();
    expect(flow.state().openCard).toBe(idAt(app, 2));
    flow.removePerson(idAt(app, 2));
    expect(flow.state().openCard).toBeNull();
    answerFor(flow, idAt(app, 1), { name: 'Sample', ...GROWN_UP });
    await flow.next();
    expect(flow.state()).toMatchObject({ page: 'respondent', openCard: null });
    flow.back();
    await quiet();
    expect(flow.state()).toMatchObject({ page: 'members', openCard: null });
  });

  it('take what is wrong with a person along when they go', async () => {
    const app = await atMembers();
    const { flow } = app;
    flow.setPeople(3);
    answerFor(flow, idAt(app, 0), familyOf(1).people[0] ?? {});
    await flow.next();
    const [, second, third] = idsOf(app);
    const wrong = () => new Set(flow.state().problems.map(({ person }) => person));
    expect(wrong()).toEqual(new Set([second, third]));
    flow.removePerson(second ?? '');
    expect(wrong()).toEqual(new Set([third]));
  });

  it('keep the head: nobody else can be it, and nothing takes it away', async () => {
    const app = await atMembers();
    const { flow } = app;
    flow.setPeople(2);
    const [head, other] = flow.state().persons;
    flow.answer('relation', 'son', head?.id);
    flow.removePerson(head?.id ?? '');
    flow.answer('relation', 'head', other?.id);
    expect(flow.state().persons).toEqual([head, other]);
    expect(await kept(app)).toEqual([head, other]);
    // The cards do not offer it either.
    const relation = flow.state().definition?.questions.find(({ code }) => code === 'relation');
    if (relation === undefined) throw new Error('The form asks for no relation.');
    expect(leftOut(flow.state().persons)(relation, other?.id ?? null)).toEqual(['head']);
  });

  it('hold the name of the head once, whichever place it is written in', async () => {
    const app = await atMembers();
    const { flow, store } = app;
    const head = idAt(app, 0);
    flow.answer('name', 'Sample from the card', head);
    expect(flow.state().answers['head_name']).toBe('Sample from the card');
    flow.back();
    await quiet();
    flow.answer('head_name', 'Sample from the household');
    expect(personAt(app, 0)).toMatchObject({
      id: head,
      answers: { name: 'Sample from the household' },
    });
    flow.leaveField('head_name');
    await quiet();
    const [draft] = await store.listDrafts();
    expect(draft?.answers).not.toHaveProperty('head_name');
    expect(JSON.stringify(draft).match(/Sample from/g)).toHaveLength(1);
    // Cleared, it keeps the member from going on, and the person keeps the other answers.
    flow.answer('gender', 'male', head);
    flow.answer('head_name', '');
    await flow.next();
    expect(problemsOf(flow)).toEqual([['head_name', null, 'mandatory_missing']]);
    expect(personAt(app, 0)).toMatchObject({ id: head, answers: { gender: 'male', name: '' } });
  });
});

describe('what is chosen in advance', () => {
  it('is the gender that the relation says, living here, and the head who answers', async () => {
    const app = await atMembers();
    const { flow } = app;
    const { people } = familyOf(5);
    flow.setPeople(5);
    flow.state().persons.forEach(({ id }, at) => answerFor(flow, id, people[at] ?? {}));
    await flow.next();
    expect(flow.state().page).toBe('respondent');
    const [draft] = await app.store.listDrafts();
    expect(draft?.presets).toEqual(['respondent']);
    expect(draft?.answers['respondent']).toBe(idAt(app, 0));
    expect(
      draft?.persons.map(({ presets = [], answers }) => [answers['relation'], ...presets]),
    ).toEqual([
      ['head', 'lives_where'],
      ['spouse', 'lives_where'],
      ['daughter', 'lives_where', 'gender'],
      ['son', 'lives_where', 'gender'],
      ['mother', 'lives_where', 'gender'],
    ]);
  });

  it('changes with one tap, and is not set again after it', async () => {
    const app = await atMembers();
    const { flow } = app;
    flow.setPeople(2);
    const id = idAt(app, 1);
    flow.answer('relation', 'son', id);
    expect(personAt(app, 1).answers).toMatchObject({ gender: 'male', lives_where: 'here' });
    flow.answer('relation', 'daughter', id);
    expect(personAt(app, 1).answers['gender']).toBe('female');
    flow.answer('gender', 'other', id);
    flow.answer('lives_where', 'outside_karnataka', id);
    flow.answer('relation', 'son', id);
    expect(personAt(app, 1)).toMatchObject({
      answers: { relation: 'son', gender: 'other', lives_where: 'outside_karnataka' },
      presets: [],
    });
    expect(await kept(app)).toEqual(flow.state().persons);
  });
});

describe('who is answering', () => {
  /** A family with an answer for each card, at the question of who answers. */
  async function answeredBy(...people: Answers[]) {
    const app = await appOn(new PhoneFolder());
    await fillUpTo(app, 'respondent', {
      household: familyOf(1).household,
      people: people.map((answers, at) =>
        at === 0 ? answers : { name: `Sample ${at}`, ...answers },
      ),
    });
    return app;
  }
  const HEAD = { gender: 'female', birth: { age: 50 }, marital_status: 'widowed' };
  const LEARNT = { education: 'sslc', work: 'home' };
  const CHILD = { relation: 'son', birth: { age: 9 }, education: 'below_primary', studying: 'no' };

  it('is the head of 18 or over, or who is tapped instead, by the ID in the bytes', async () => {
    const app = await answeredBy({ ...HEAD, ...LEARNT }, { ...GROWN_UP });
    const { flow, store } = app;
    expect(flow.state().answers['respondent']).toBe(idAt(app, 0));
    flow.answer('respondent', idAt(app, 1));
    await flow.next();
    const other = idAt(app, 1);
    await flow.save();
    const { answers, persons, flags } = await lastSaved(store);
    expect([answers['respondent'], persons[1]?.id, flags]).toEqual([other, other, []]);
  });

  it('is asked again when that person has gone, or is a child after all', async () => {
    const app = await answeredBy(
      { ...HEAD, birth: { age: 16 }, work: 'home', studying: 'no', education: 'sslc' },
      GROWN_UP,
    );
    const { flow } = app;
    // The head is a child, so nobody is chosen in advance.
    expect(flow.state().answers['respondent']).toBeNull();
    await flow.next();
    expect(problemsOf(flow)).toEqual([['respondent', null, 'mandatory_missing']]);
    flow.answer('respondent', idAt(app, 1));
    await flow.next();
    expect(flow.state().page).toBe('review');
    // Another grown-up comes, and the one who answered goes.
    flow.change('members', 'name', idAt(app, 1));
    flow.addPerson();
    answerFor(flow, idAt(app, 2), { name: 'Sample 2', ...GROWN_UP });
    flow.removePerson(idAt(app, 1));
    expect(flow.state().answers['respondent']).toBeNull();
    await flow.next();
    expect(flow.state()).toMatchObject({
      page: 'respondent',
      isChanging: true,
      look: { at: 'respondent', person: null },
    });
    flow.answer('respondent', idAt(app, 1));
    await flow.next();
    expect(flow.state()).toMatchObject({ page: 'review', isChanging: false });
  });

  it('is not forgotten while the age of that person is typed again', async () => {
    const app = await answeredBy({ ...HEAD, ...LEARNT }, GROWN_UP);
    const { flow } = app;
    const other = idAt(app, 1);
    flow.answer('respondent', other);
    await flow.next();
    flow.change('members', 'birth', other);
    // On the way to 35 it is 3, and a child does not answer beside a grown-up.
    flow.answer('birth', { age: 3 }, other);
    expect(flow.state().answers['respondent']).toBeNull();
    flow.answer('birth', { age: 35 }, other);
    expect(flow.state().answers['respondent']).toBe(other);
    await flow.next();
    expect(flow.state()).toMatchObject({ page: 'review', answers: { respondent: other } });
  });

  it('can be anybody where nobody is 18, and the record says so', async () => {
    const app = await answeredBy(
      { ...HEAD, birth: { age: 16 }, work: 'home', studying: 'no', education: 'sslc' },
      CHILD,
    );
    const { flow, store } = app;
    expect(flow.state().answers['respondent']).toBeNull();
    flow.answer('respondent', idAt(app, 1));
    const child = idAt(app, 1);
    await flow.next();
    await flow.save();
    expect(flow.state().soft.map(({ code }) => code)).toEqual(['head_under_18']);
    await flow.save(flow.state().soft);
    const { answers, flags } = await lastSaved(store);
    expect([answers['respondent'], flags]).toEqual([child, ['head_under_18']]);
  });
});

describe('the list that is saved', () => {
  it.each([1, 5, 16])('is exactly the final one, for a family of %i', async (size) => {
    const app = await appOn(new PhoneFolder());
    const { flow, store } = app;
    await fillUpTo(app, 'members');
    // Two are entered and go again: one in the middle, and one at the end.
    flow.setPeople(3);
    flow.answer('name', 'Sample who goes', idAt(app, 1));
    flow.answer('name', 'Sample who goes too', idAt(app, 2));
    flow.removePerson(idAt(app, 1));
    flow.removePerson(idAt(app, 1));
    await fillUpTo(app, 'review', familyOf(size));
    if (size > 1) {
      flow.change('members', 'name', idAt(app, 1));
      flow.answer('name', 'Sample who was corrected', idAt(app, 1));
      await flow.next();
    }
    const shown = flow.state().persons;
    expect(shown).toHaveLength(size);
    await flow.save();
    if (size === 16) {
      expect(flow.state().soft.map(({ code }) => code)).toEqual(['family_over_15']);
      await flow.save(flow.state().soft);
    }
    const { persons } = await lastSaved(store);
    expect(persons.map(({ id }) => id)).toEqual(shown.map(({ id }) => id));
    expect(persons.map(({ answers }) => answers['name'])).toEqual([
      familyOf(1).household['head_name'],
      ...(size > 1 ? ['Sample who was corrected'] : []),
      ...familyOf(size)
        .people.slice(2)
        .map((answers) => answers['name']),
    ]);
  });
});
