/** @jest-environment node */
import type { FormDefinition, Question } from '@/services/form-engine';
import { HIDES_MANDATORY, VERSION_1 } from '@/services/form-engine/testing';
import type { Answer, Answers } from '@/services/record-store/types';
import { PhoneFolder } from '@/storage/node/phone';

import { softIn } from './checks';
import type { Page } from './pages';
import {
  answerFor,
  appOn,
  familyOf,
  fillPage,
  fillUpTo,
  lastSaved,
  openNewest,
  problemsOf,
  quiet,
  type App,
  type Family,
} from './testing';

const FAMILY = familyOf(5);

async function atReview(family = FAMILY) {
  const app = await appOn(new PhoneFolder());
  await fillUpTo(app, 'review', family);
  return app;
}
const idAt = ({ flow }: App, at: number) => flow.state().persons[at]?.id ?? '';
const softCodes = ({ flow }: App) => flow.state().soft.map(({ code }) => code);

describe('a change from Review', () => {
  it('returns to Review, where the draft stood all the time', async () => {
    const phone = new PhoneFolder();
    const app = await appOn(phone);
    const { flow, store } = app;
    await fillUpTo(app, 'review');
    const id = idAt(app, 3);
    flow.change('members', 'study_class', id);
    expect(flow.state()).toMatchObject({
      page: 'members',
      isChanging: true,
      openCard: id,
      look: { at: 'study_class', person: id },
    });
    flow.answer('study_class', 'class_10', id);
    await quiet();
    // The phone dies here: the answer is there, and the form opens at Review again.
    const later = await appOn(phone.twin());
    await openNewest(later.flow);
    expect(later.flow.state()).toMatchObject({ page: 'review', isChanging: false });
    expect(later.flow.state().persons[3]?.answers['study_class']).toBe('class_10');

    await flow.next();
    expect(flow.state()).toMatchObject({ page: 'review', isChanging: false, look: null });
    expect((await store.listDrafts())[0]?.step).toBe('review');
  });

  it('asks what is asked now because of it first, on the same page and on a later one', async () => {
    const app = await atReview();
    const { flow } = app;
    const id = idAt(app, 3);
    // The boy of 14 is 19 after all: the marital status and the work of a grown-up are asked.
    flow.change('members', 'birth', id);
    flow.answer('birth', { age: 19 }, id);
    await flow.next();
    expect(problemsOf(flow)).toEqual([
      ['marital_status', id, 'mandatory_missing'],
      ['work', id, 'mandatory_missing'],
    ]);
    expect(flow.state()).toMatchObject({ page: 'members', isChanging: true, openCard: id });
    answerFor(flow, id, { marital_status: 'never_married', work: 'student' });
    await flow.next();
    expect(flow.state().page).toBe('review');
  });

  it('that takes the one who answers away leads to that question, with the head chosen', async () => {
    const app = await atReview();
    const { flow } = app;
    const [head, spouse] = [idAt(app, 0), idAt(app, 1)];
    flow.change('respondent', 'respondent');
    flow.answer('respondent', spouse);
    await flow.next();
    flow.change('members', 'name', spouse);
    flow.removePerson(spouse);
    await flow.next();
    expect(flow.state()).toMatchObject({
      page: 'respondent',
      isChanging: true,
      answers: { respondent: head },
    });
    await flow.next();
    expect(flow.state().page).toBe('review');
  });

  describe('in a form where an added question brings another one for every member', () => {
    /** Question 2 of the household brings question 4 of each member, mandatory or not. */
    const definition = (isMandatory: boolean): FormDefinition => ({
      ...HIDES_MANDATORY,
      version_no: 2,
      questions: HIDES_MANDATORY.questions.map((question) =>
        question.code === 'q004' ? { ...question, mandatory: isMandatory } : question,
      ),
    });
    async function answeredNo(isMandatory: boolean) {
      const app = await appOn(new PhoneFolder());
      app.world.versions = [
        {
          versionNo: 2,
          status: 'published',
          startsAt: '2027-01-01T00:00:00Z',
          definition: definition(isMandatory),
        },
      ];
      const family: Family = {
        household: { head_name: 'Sample' },
        people: [{ gender: 'female', birth: { age: 40 } }],
      };
      await fillUpTo(app, 'added', family);
      app.flow.answer('q001', 'yes');
      app.flow.answer('q002', 'no');
      await app.flow.next();
      await fillUpTo(app, 'review', family);
      app.flow.change('added', 'q002');
      app.flow.answer('q002', 'yes');
      app.flow.answer('q003', 2);
      await app.flow.next();
      return app;
    }

    it('leads to it, and shows an optional one once', async () => {
      const app = await answeredNo(false);
      const { flow } = app;
      const look = { at: 'q004', person: idAt(app, 0) };
      expect(flow.state()).toMatchObject({ page: 'members', isChanging: true, look, problems: [] });
      // The draft is still at Review, where it would open again.
      expect((await app.store.listDrafts())[0]?.step).toBe('review');
      await flow.next();
      expect(flow.state()).toMatchObject({ page: 'review', isChanging: false });
    });

    it('does not lead to one that has its answer from before', async () => {
      const app = await answeredNo(true);
      const { flow } = app;
      flow.answer('q004', 'yes', idAt(app, 0));
      await flow.next();
      for (const answer of ['no', 'yes']) {
        flow.change('added', 'q002');
        flow.answer('q002', answer);
        await flow.next();
        expect(flow.state()).toMatchObject({ page: 'review', isChanging: false });
      }
      expect(flow.state().persons[0]?.answers['q004']).toBe('yes');
    });

    it('does not let go of a mandatory one', async () => {
      const app = await answeredNo(true);
      const { flow } = app;
      expect(flow.state()).toMatchObject({ page: 'members', look: { at: 'q004' } });
      await flow.next();
      expect(problemsOf(flow)).toEqual([['q004', idAt(app, 0), 'mandatory_missing']]);
      // Back leads to Review all the same, and Save to the question.
      flow.back();
      await quiet();
      expect(flow.state().page).toBe('review');
      await flow.save();
      expect(flow.state()).toMatchObject({ page: 'members', isChanging: true });
      flow.answer('q004', 'yes', idAt(app, 0));
      await flow.next();
      await flow.save();
      expect(flow.state().stage).toBe('saved');
    });
  });
});

it('a question that stands on Review itself holds the household there until it is answered', async () => {
  const app = await appOn(new PhoneFolder());
  const { flow, store, world } = app;
  const asked: Question = {
    code: 'q001',
    scope: 'household',
    step: 'review',
    type: 'yes_no',
    core: false,
    mandatory: true,
    label: { kn: 'ಮಾದರಿ', en: 'Sample' },
  };
  const definition = { ...VERSION_1, version_no: 2, questions: [...VERSION_1.questions, asked] };
  const startsAt = '2027-01-01T00:00:00Z';
  world.versions = [{ versionNo: 2, status: 'published', startsAt, definition }];
  await fillUpTo(app, 'review', familyOf(1));
  await flow.save();
  expect(flow.state()).toMatchObject({ page: 'review', look: { at: 'q001', person: null } });
  expect(problemsOf(flow)).toEqual([['q001', null, 'mandatory_missing']]);
  // Nothing is being changed: Back leads to the page before, as it always does.
  flow.back();
  await quiet();
  expect(flow.state()).toMatchObject({ page: 'respondent', isChanging: false });
  await flow.next();
  flow.answer('q001', 'yes');
  await flow.save();
  expect((await lastSaved(store)).answers).toMatchObject({ q001: 'yes' });
});

describe('a hard check', () => {
  it.each<[string, 'household' | 'members', string, Answer, string]>([
    ['nothing', 'household', 'ration_card', null, 'mandatory_missing'],
    ['nine digits', 'household', 'mobile', '012345678', 'mobile_not_ten_digits'],
    ['a year to come', 'members', 'birth', { birth_date: '2027-03-09' }, 'date_in_future'],
    ['121 years', 'members', 'birth', { age: 121 }, 'age_over_120'],
  ])('holds %s on its page, and Save leads to it', async (_what, page, code, answer, problem) => {
    const app = await atReview();
    const { flow, store } = app;
    const id = page === 'members' ? idAt(app, 1) : null;
    const good = flow.state().persons[1]?.answers[code] ?? flow.state().answers[code] ?? null;
    flow.change(page, code, id);
    flow.answer(code, answer, id);
    await flow.next();
    expect(flow.state()).toMatchObject({ page, look: { at: code, person: id } });
    expect(problemsOf(flow)).toEqual([[code, id, problem]]);
    flow.back();
    await quiet();
    expect(flow.state()).toMatchObject({ page: 'review', problems: [] });
    await flow.save();
    expect(flow.state()).toMatchObject({ stage: 'form', page, isChanging: true });
    expect(problemsOf(flow)).toEqual([[code, id, problem]]);
    expect(await store.listRecords()).toEqual([]);
    flow.answer(code, good, id);
    await flow.next();
    expect(flow.state()).toMatchObject({ page: 'review', isChanging: false });
    await flow.save();
    expect(flow.state().stage).toBe('saved');
  });

  it('refuses a prepared draft with no head at Save, until somebody is the head', async () => {
    const app = await atReview();
    const { flow, store } = app;
    await flow.close();
    const [draft] = await store.listDrafts();
    await store.updateDraft(draft?.recordId ?? '', ({ answers, persons, ...content }) => ({
      ...content,
      answers: { ...answers, head_name: 'Sample' },
      persons: persons.slice(1),
    }));
    await openNewest(flow);
    await flow.save();
    const first = idAt(app, 0);
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'members', openCard: first });
    expect(problemsOf(flow)).toEqual([['relation', first, 'no_head']]);
    expect(flow.state().problems[0]?.words).toBe('check.hard.no_head');
    expect(await store.listRecords()).toEqual([]);

    flow.answer('relation', 'head', first);
    await flow.next();
    await flow.next();
    await flow.save();
    const { answers, persons } = await lastSaved(store);
    expect(answers['head_name']).toBe(persons[0]?.answers['name']);
    expect(answers['head_name']).toBe(FAMILY.people[1]?.['name']);
  });
});

describe('a soft check', () => {
  /** A family that raises all three that need no lookup. */
  const [head, spouse, ...others] = familyOf(16).people;
  const ODD: Family = {
    ...FAMILY,
    people: [
      { ...head, birth: { age: 17 }, studying: 'no' },
      { ...spouse, name: familyOf(16).people[2]?.['name'] ?? null },
      ...others,
    ],
  };
  const ALL = ['family_over_15', 'head_under_18', 'same_name_twice'];

  it('is asked about once at Save, and stands in the bytes when it is passed', async () => {
    const app = await atReview(ODD);
    const { flow, store } = app;
    await flow.save();
    expect(flow.state()).toMatchObject({ stage: 'form', page: 'review' });
    expect(softCodes(app)).toEqual(ALL);
    expect(await store.listRecords()).toEqual([]);
    // The sheet was closed, and Save is pressed again: it asks again.
    await flow.save();
    expect(softCodes(app)).toEqual(ALL);
    await flow.save(flow.state().soft);
    expect(flow.state().stage).toBe('saved');
    expect((await lastSaved(store)).flags).toEqual(ALL);
  });

  it('that was passed on Next is not asked about again, and Review can say so', async () => {
    const app = await appOn(new PhoneFolder());
    const { flow, store } = app;
    await fillUpTo(app, 'members');
    flow.setPeople(16);
    flow.state().persons.forEach(({ id }, at) => answerFor(flow, id, ODD.people[at] ?? {}));
    const found = softIn(flow.state(), flow.lookups);
    expect([found.passed, found.toAsk.map(({ code }) => code)]).toEqual([[], ALL]);
    await flow.next(found.toAsk);
    await fillUpTo(app, 'respondent');
    flow.answer('respondent', idAt(app, 1));
    await flow.next();
    expect(softIn(flow.state(), flow.lookups)).toEqual({ passed: found.toAsk, toAsk: [] });
    await flow.save();
    expect(flow.state().stage).toBe('saved');
    expect((await lastSaved(store)).flags).toEqual(ALL);
  });

  it('is asked about again when its answers change, and leaves no flag when it is over', async () => {
    const app = await atReview(ODD);
    const { flow, store } = app;
    await flow.save();
    const { soft } = flow.state();
    const id = idAt(app, 0);
    flow.change('members', 'birth', id);
    expect(flow.state().soft).toEqual([]);
    flow.answer('birth', { age: 16 }, id);
    await flow.next(soft);
    await flow.save();
    expect(softCodes(app)).toEqual(['head_under_18']);
    flow.change('members', 'birth', id);
    flow.answer('birth', { age: 18 }, id);
    await flow.next();
    await flow.save();
    expect(flow.state().stage).toBe('saved');
    expect((await lastSaved(store)).flags).toEqual(['family_over_15', 'same_name_twice']);
  });

  it('of a mobile number that another household of this phone has goes with its question', async () => {
    const app = await atReview();
    const { flow, store, world } = app;
    world.mobiles.add(String(FAMILY.household['mobile']));
    await flow.save();
    expect(softCodes(app)).toEqual(['mobile_on_phone']);
    await flow.save(flow.state().soft);
    expect((await lastSaved(store)).flags).toEqual(['mobile_on_phone']);
  });
});

it('the bytes do not say what was chosen in advance and what was tapped', async () => {
  const saved = async (isTapped: boolean) => {
    const app = await atReview();
    const { flow, store } = app;
    if (isTapped) {
      flow.change('members', 'gender', idAt(app, 0));
      for (const { id, answers } of flow.state().persons) {
        flow.answer('gender', answers['gender'] ?? null, id);
        flow.answer('lives_where', 'here', id);
      }
      await flow.next();
      flow.change('respondent', 'respondent');
      flow.answer('respondent', idAt(app, 0));
      await flow.next();
    }
    const [draft] = await store.listDrafts();
    const marks = [draft, ...(draft?.persons ?? [])].flatMap((one) => one?.presets ?? []);
    const ids = [draft?.recordId ?? '', ...flow.state().persons.map(({ id }) => id)];
    await flow.save();
    const [record] = await store.listRecords();
    const revision = await store.readRevision(record?.id ?? '', 1);
    const text = new TextDecoder().decode(revision?.bytes);
    return { marks, text: ids.reduce((now, id, at) => now.replaceAll(id, `id-${at}`), text) };
  };
  const [chosen, tapped] = [await saved(false), await saved(true)];
  expect(chosen.marks).toHaveLength(9);
  expect(tapped.marks).toEqual([]);
  expect(chosen.text).toBe(tapped.text);
  expect(chosen.text).not.toContain('preset');
});

it('a draft of Phase 1, which knows no persons, is finished in this form', async () => {
  const phone = new PhoneFolder();
  const { store: before } = await appOn(phone);
  const { recordId } = await before.createDraft(1, 'meeting');
  await before.putProgress(recordId, { atHome: 'yes', consentAt: '2027-03-08T05:40:12Z' });
  const { household } = FAMILY;
  const answers: Answers = { consent_count: 'yes', consent_contact: 'no', ...household };
  for (const [code, answer] of Object.entries(answers)) {
    await before.putAnswer(recordId, null, code, answer);
  }
  await before.putProgress(recordId, { step: 'review' });

  const app = await appOn(phone);
  const { flow, store } = app;
  await openNewest(flow);
  expect(flow.state()).toMatchObject({ page: 'review', answers: household });
  const [head] = flow.state().persons;
  expect(head?.answers).toEqual({
    name: household['head_name'],
    relation: 'head',
    lives_where: 'here',
  });
  // It is the same person the next time, and the name stands once.
  await flow.close();
  await openNewest(flow);
  expect(flow.state().persons).toEqual([head]);
  expect((await store.listDrafts())[0]?.answers).not.toHaveProperty('head_name');

  // Save leads to what is missing, and each Next to the next of it.
  const led: Page[] = [];
  await flow.save();
  while (flow.state().page !== 'review') {
    led.push(flow.state().page);
    fillPage(flow);
    await flow.next();
  }
  expect(led).toEqual(['place', 'members', 'respondent']);
  await flow.save();
  const { answers: saved, persons } = await lastSaved(store);
  expect(saved).toMatchObject({ head_name: household['head_name'], respondent: head?.id });
  expect(persons).toHaveLength(5);
  expect(persons[0]).toMatchObject({ id: head?.id, answers: { name: household['head_name'] } });
});
