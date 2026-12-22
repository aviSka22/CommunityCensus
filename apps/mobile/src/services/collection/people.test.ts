/** @jest-environment node */
import { person, question, TODAY, VERSION_1 } from '@/services/form-engine/testing';

import { leftOut, whoCanAnswer } from './people';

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

it('only the first person is offered to be the head', () => {
  const notOffered = leftOut([person('p1'), person('p2')]);
  const relation = question(VERSION_1, 'relation');
  expect(notOffered(relation, 'p1')).toEqual([]);
  expect(notOffered(relation, 'p2')).toEqual(['head']);
  expect(notOffered(question(VERSION_1, 'gender'), 'p2')).toEqual([]);
});
