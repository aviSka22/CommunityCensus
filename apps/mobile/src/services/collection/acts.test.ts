/** @jest-environment node */
import { TODAY } from '@/services/form-engine/testing';
import type { Answers, DraftContent, DraftPerson } from '@/services/record-store/types';

import { addPeople, answerTo, isEmpty, newPerson, preset, removePeople, untouched } from './acts';

const person = (id: string, answers: Answers = {}, presets: readonly string[] = []) => ({
  id,
  answers,
  presets,
});
const holding = (...persons: DraftPerson[]): DraftContent => ({ answers: {}, persons });
const only = ({ persons: [first] }: DraftContent) => first;

describe('an answer', () => {
  it('stands with the household or with one person, and with nobody else', () => {
    const before = holding(person('p1'), person('p2', { name: 'Sample' }));
    expect(answerTo(null, 'land', 'none', TODAY)(before)).toMatchObject({
      answers: { land: 'none' },
      persons: before.persons,
    });
    expect(answerTo('p2', 'work', 'home', TODAY)(before).persons).toEqual([
      person('p1'),
      person('p2', { name: 'Sample', work: 'home' }),
    ]);
  });

  it('about somebody who has gone is dropped', () => {
    const before = holding(person('p1'));
    expect(answerTo('p2', 'name', 'Sample', TODAY)(before)).toEqual(before);
  });

  it('is the family’s own from the first touch, also when it is the one that stood there', () => {
    const chosen = preset(person('p1'), 'lives_where', 'here');
    expect(chosen).toEqual(person('p1', { lives_where: 'here' }, ['lives_where']));
    const touched = answerTo('p1', 'lives_where', 'here', TODAY)(holding(chosen));
    expect(only(touched)).toEqual(person('p1', { lives_where: 'here' }));
  });

  it.each([
    [undefined, true],
    [null, true],
    ['', true],
    ['  ', true],
    [[], true],
    [{} as { age: number }, true],
    ['no', false],
    [0, false],
    [['well'], false],
    [{ age: 0 }, false],
  ])('%j is empty: %s', (answer, expected) => expect(isEmpty(answer)).toBe(expected));
});

describe('the gender', () => {
  const related = (relation: string | null, before: DraftPerson) =>
    only(answerTo('p1', 'relation', relation, TODAY)(holding(before)));

  it('follows the relation, and goes with one that says nothing about it', () => {
    const son = related('son', person('p1'));
    expect(son).toEqual(person('p1', { relation: 'son', gender: 'male' }, ['gender']));
    const daughter = related('daughter', son ?? person(''));
    expect(daughter?.answers).toEqual({ relation: 'daughter', gender: 'female' });
    expect(daughter?.presets).toEqual(['gender']);
    const spouse = related('spouse', daughter ?? person(''));
    expect(spouse).toEqual(person('p1', { relation: 'spouse', gender: null }));
  });

  it('that somebody chose is never set again', () => {
    const chosen = person('p1', { relation: 'son', gender: 'other' });
    expect(related('daughter', chosen)?.answers).toEqual({ relation: 'daughter', gender: 'other' });
    expect(related('spouse', chosen)?.answers).toEqual({ relation: 'spouse', gender: 'other' });
  });

  it('is not made up where the relation does not say it', () => {
    expect(related('not_related', person('p1'))?.answers).toEqual({ relation: 'not_related' });
  });
});

describe('the cards', () => {
  it('begin with a person who lives here, as chosen in advance, and nothing else', () => {
    expect(newPerson('p1', TODAY)).toEqual(person('p1', { lives_where: 'here' }, ['lives_where']));
  });

  it('are added once, also when the storage is asked twice', () => {
    const add = addPeople(['p2', 'p3'], TODAY);
    const once = add(holding(person('p1')));
    expect(once.persons.map(({ id }) => id)).toEqual(['p1', 'p2', 'p3']);
    const answered = answerTo('p2', 'name', 'Sample', TODAY)(once);
    expect(add(answered)).toEqual(answered);
    expect(
      removePeople(['p2'])(removePeople(['p2'])(answered)).persons.map(({ id }) => id),
    ).toEqual(['p1', 'p3']);
  });

  it('that nobody has touched go first from the end, and the first one never goes', () => {
    const fresh = (id: string) => newPerson(id, TODAY);
    const daughter = answerTo('p4', 'relation', 'daughter', TODAY);
    const cards = daughter(
      holding(
        fresh('p1'),
        fresh('p2'),
        { ...fresh('p3'), answers: { lives_where: 'here', name: ' ', own_mobile: null } },
        fresh('p4'),
        fresh('p5'),
      ),
    ).persons;
    expect(untouched(cards, 1)).toEqual(['p5']);
    expect(untouched(cards, 2)).toEqual(['p3', 'p5']);
    expect(untouched(cards, 4)).toEqual(['p2', 'p3', 'p5']);
    // A preset that somebody has tapped is an entry.
    const touched = answerTo('p5', 'lives_where', 'here', TODAY)(holding(...cards)).persons;
    expect(untouched(touched, 1)).toEqual(['p3']);
  });
});
