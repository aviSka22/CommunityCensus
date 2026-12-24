/** @jest-environment node */
import { finalAnswers, HEAD, isTapped, optionsOf } from '@/services/form-engine';
import { chance } from '@/services/record-store/testing';
import type { Answer } from '@/services/record-store/types';
import { PhoneFolder } from '@/storage/node/phone';
import { StorageError } from '@/storage/ports';

import { isEmpty } from './acts';
import { keyOf } from './desk';
import { pageOf, PAGES } from './pages';
import { givenOf } from './people';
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
} from './testing';
import type { CollectionState } from './types';

const FAMILY = familyOf(8);
const FULL = 13;

/** What the member has answered, by person and question. The name of the head counts once. */
function answered({ flow }: App): ReadonlyMap<string, Answer> {
  const { answers, persons } = flow.state();
  const { head_name: name = null, respondent: _derived, ...others } = answers;
  const household = persons.length > 0 ? others : { ...others, head_name: name };
  const all = [{ id: null, answers: household, presets: [] }, ...persons].flatMap(
    ({ id, answers: own, presets = [] }) =>
      Object.entries(own)
        .filter(([code, answer]) => !isEmpty(answer) && !presets.includes(code))
        .map(([code, answer]) => [keyOf(code, id), answer] as const),
  );
  return new Map(all);
}

type Keys = Iterable<string>;
const NONE: Keys = [];

/** The record says what stood on the screen when it was saved. */
async function expectSaved({ store }: App, stood: CollectionState, where: string): Promise<void> {
  if (stood.definition === null) throw new Error('No form was open.');
  const { answers, persons } = await lastSaved(store);
  const said = Object.fromEntries(persons.map((one) => [one.id, one.answers]));
  const all = finalAnswers(stood.definition, stood, stood.today, []);
  expect([where, answers, said]).toEqual([where, all.answers, all.persons]);
}

/** A member who does anything at any time, also what no page would offer, and ends it in order. */
async function walk(seed: number, length: number): Promise<void> {
  const pick = chance(seed);
  const phone = new PhoneFolder();
  const app = await appOn(phone);
  const { flow, store, world } = app;
  let isFull = false;

  const people = () => flow.state().persons.map(({ id }) => id);
  function someQuestion() {
    const { definition, persons } = flow.state();
    const all = definition?.questions ?? [];
    const question = pick(all.filter(({ scope }) => scope !== 'member' || persons.length > 0));
    return { question, person: question.scope === 'member' ? pick(people()) : null };
  }

  /** Each says which answers it may change or take away. */
  const acts = {
    answer(): Keys {
      const { definition } = flow.state();
      const { question, person } = someQuestion();
      const { code } = question;
      const [head = null] = people();
      if (definition === null || (code === 'relation' && person === head)) return NONE;
      const known = [FAMILY.household, ...FAMILY.people].flatMap((one) => one[code] ?? []);
      const options = optionsOf(definition, question).map((option) => option.code);
      const all = [...known, ...options, ...(code === 'respondent' ? people() : [])];
      const isCount = code === definition.consent.count_question;
      const answer = pick(all.filter((one) => one !== HEAD));
      flow.answer(code, isCount ? 'yes' : isTapped(question) ? answer : pick([answer, '']), person);
      if (pick([true, false])) flow.leaveField(code, person);
      return [code === 'head_name' ? keyOf('name', head) : keyOf(code, person)];
    },
    async page(): Promise<Keys> {
      const all = answered(app).keys();
      fillPage(flow, FAMILY);
      await flow.next();
      return all;
    },
    async next(): Promise<Keys> {
      await flow.next();
      return NONE;
    },
    async back(): Promise<Keys> {
      // On a full phone it leaves the form, without what the member was told is not kept.
      if (isFull) return NONE;
      flow.back();
      await quiet();
      await openNewest(flow);
      return NONE;
    },
    people(): Keys {
      if (people().length > 0) flow.setPeople(pick([1, 3, 5, 8]));
      return NONE;
    },
    oneMore(): Keys {
      if ([1, 2, 3, 4, 5, 6, 7].includes(people().length)) flow.addPerson();
      return NONE;
    },
    remove(): Keys {
      const [head] = people();
      const id = pick(people());
      if (head === undefined || id === undefined) return NONE;
      const theirs = [...answered(app).keys()].filter((key) => key.startsWith(id));
      flow.removePerson(id);
      return id === head ? NONE : theirs;
    },
    where(): Keys {
      flow.meetAt(pick(['yes', 'no']));
      flow.choosePlace(pick([HERE, THERE]));
      return NONE;
    },
    change(): Keys {
      const { question, person } = someQuestion();
      if (flow.state().page === 'review') flow.change(pageOf(question), question.code, person);
      return NONE;
    },
    async signInAgain(): Promise<Keys> {
      if (isFull) return NONE;
      await flow.tryAgain();
      const { page, isChanging } = flow.state();
      world.store = { ...store };
      flow.followMember();
      await openNewest(flow);
      expect(flow.state().page).toBe(isChanging ? 'review' : page);
      return NONE;
    },
    async full(): Promise<Keys> {
      // Try again also ends a Save that found no space.
      isFull = !isFull;
      phone.fault = (step) => {
        if (isFull && /: (INSERT|UPDATE|DELETE)/.test(step)) throw new StorageError(FULL);
      };
      if (!isFull) await flow.tryAgain();
      return NONE;
    },
    async save(): Promise<Keys> {
      if (flow.state().page === 'review') await flow.save();
      if (flow.state().soft.length > 0) await flow.save(flow.state().soft);
      return NONE;
    },
    /** The phone has saved this family before. */
    async another(): Promise<Keys> {
      await flow.passDuplicate();
      return NONE;
    },
  };
  /** What brings the form on comes more often. */
  const { answer, page, save } = acts;
  const often = [...Object.values(acts), answer, answer, answer, answer, page, page, page, save];

  await flow.start();
  for (let step = 0; step < length; step += 1) {
    const stood = flow.state();
    const before = answered(app);
    // The page that asks about the same family leaves nothing else to be done.
    const asked = [acts.another, acts.back, ...(isFull ? [acts.full] : [])];
    const act = pick(flow.state().stage === 'duplicate' ? asked : often);
    const where = `step ${step}: ${act.name}`;
    const mayChange = new Set(await act());
    await quiet();
    if (flow.state().stage === 'saved') {
      await expectSaved(app, stood, where);
      await flow.startNew();
      continue;
    }
    const after = answered(app);
    for (const [key, was] of before) {
      if (!mayChange.has(key)) expect([where, key, after.get(key)]).toEqual([where, key, was]);
    }
    // What is being typed may still wait, as everything does on a full phone.
    if (isFull || pick([true, false])) continue;
    await flow.tryAgain();
    const { answers, persons, atHome, today } = flow.state();
    const drafts = await store.listDrafts();
    const kept = drafts.map((draft) => [draft.atHome, givenOf(draft, today)]);
    expect([where, kept]).toEqual([where, [[atHome, { answers, persons }]]]);
  }

  if (isFull) await acts.full();
  await acts.another();
  for (let turn = 0; flow.state().stage === 'form' && turn < PAGES.length; turn += 1) {
    // The page of the household gives it, and the form may stand behind that one.
    flow.answer('head_name', FAMILY.household['head_name'] ?? null);
    await fillUpTo(app, 'review', FAMILY);
    const stood = flow.state();
    await acts.save();
    await acts.another();
    if (flow.state().stage === 'saved') await expectSaved(app, stood, 'the end');
  }
  expect(flow.state().stage).toBe('saved');
}

it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])(
  'no act takes away what it is not about, and the storage holds what is shown: walk %i',
  (seed) => walk(seed, 100),
);
