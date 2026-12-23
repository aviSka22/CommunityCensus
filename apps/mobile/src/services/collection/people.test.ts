/** @jest-environment node */
import { person, question, TODAY, VERSION_1 } from '@/services/form-engine/testing';

import { givenOf, leftOut, presetRespondent, whoCanAnswer } from './people';

const aged = (id: string, age: number) => person(id, { birth: { age } });
const idsOf = (persons: readonly { readonly id: string }[]) => persons.map(({ id }) => id);

describe('who can answer for the family', () => {
  it('is everyone of 18 or over, by the age or by the date of birth', () => {
    const family = [
      aged('p1', 40),
      aged('p2', 17),
      aged('p3', 18),
      person('p4', { birth: { birth_date: '2009-03-08' } }),
      person('p5', { birth: { birth_date: '2009-03-09' } }),
      person('p6'),
    ];
    expect(idsOf(whoCanAnswer(family, TODAY))).toEqual(['p1', 'p3', 'p4']);
  });

  it('is the whole family where nobody is known to be 18', () => {
    const family = [aged('p1', 16), aged('p2', 9), person('p3')];
    expect(idsOf(whoCanAnswer(family, TODAY))).toEqual(['p1', 'p2', 'p3']);
    expect(whoCanAnswer([], TODAY)).toEqual([]);
  });
});

describe('the relation that is offered', () => {
  const relation = question(VERSION_1, 'relation');
  const others = (relation.options ?? []).map(({ code }) => code).filter((one) => one !== 'head');

  it('is Head alone for the head, and any other for the rest of the family', () => {
    const notOffered = leftOut([person('p1', { relation: 'head' }), person('p2')]);
    expect(others).toHaveLength(13);
    expect(notOffered(relation, 'p1')).toEqual(others);
    expect(notOffered(relation, 'p2')).toEqual(['head']);
    expect(notOffered(question(VERSION_1, 'gender'), 'p1')).toEqual([]);
    expect(notOffered(question(VERSION_1, 'gender'), 'p2')).toEqual([]);
  });

  it('can be Head for the first person where nobody is it', () => {
    const notOffered = leftOut([person('p1', { relation: 'son' }), person('p2')]);
    expect(notOffered(relation, 'p1')).toEqual([]);
    expect(notOffered(relation, 'p2')).toEqual(['head']);
  });
});

describe('who answers', () => {
  const family = (respondent: string | null, headIsAged: number, otherIsAged = 45) => ({
    answers: { respondent },
    persons: [
      person('p1', { relation: 'head', name: 'Sample', birth: { age: headIsAged } }),
      aged('p2', otherIsAged),
    ],
  });
  const answering = (content: ReturnType<typeof family>) =>
    givenOf(content, TODAY).answers['respondent'];
  const chosen = (content: ReturnType<typeof family>) => {
    const { answers, presets = [] } = presetRespondent(TODAY)(content);
    return [answers['respondent'], presets];
  };

  it('is nobody any more who has gone, or who is a child beside a grown-up', () => {
    expect(answering(family('p2', 40))).toBe('p2');
    expect(answering(family('p2', 40, 4))).toBeNull();
    expect(answering(family('p3', 40))).toBeNull();
    // Where nobody is 18, everyone can (D3).
    expect(answering(family('p2', 16, 4))).toBe('p2');
  });

  it('is the head of 18 or over in advance, and never instead of somebody who can', () => {
    expect(chosen(family(null, 18))).toEqual(['p1', ['respondent']]);
    expect(chosen(family('p3', 18))).toEqual(['p1', ['respondent']]);
    expect(chosen(family('p2', 18))).toEqual(['p2', []]);
    expect(chosen(family(null, 17))).toEqual([null, []]);
  });

  it('is written down for no reason when nothing changes', () => {
    const settled = family('p2', 40);
    expect(presetRespondent(TODAY)(settled)).toBe(settled);
  });
});

it('the name of the head is given to both questions that ask for it', () => {
  const head = person('p1', { relation: 'head', name: 'Sample' });
  expect(givenOf({ answers: {}, persons: [head] }, TODAY).answers).toMatchObject({
    head_name: 'Sample',
  });
  const nobody = { answers: { head_name: ' ' }, persons: [] };
  expect(givenOf(nobody, TODAY).answers).toEqual({ head_name: ' ', respondent: null });
});
