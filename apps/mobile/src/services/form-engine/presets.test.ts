/** @jest-environment node */
import { ageOn } from './age';
import { presets, RELATION_GENDER_V1 } from './presets';
import { person, question, TODAY, VERSION_1 } from './testing';

const RELATIONS = question(VERSION_1, 'relation').options?.map(({ code }) => code) ?? [];
const head = (birth: { age: number } | { birth_date: string }) =>
  person('p1', { relation: 'head', birth });

describe('the gender', () => {
  it('follows ten of the fourteen relations', () => {
    expect(RELATIONS).toHaveLength(14);
    expect(
      [...RELATION_GENDER_V1.keys()].filter((code) => !RELATIONS.includes(String(code))),
    ).toEqual([]);
    const follows = Object.fromEntries(
      RELATIONS.map((relation) => [relation, presets({ relation }, [], TODAY).gender ?? null]),
    );
    expect(follows).toEqual({
      head: null,
      spouse: null,
      son: 'male',
      daughter: 'female',
      father: 'male',
      mother: 'female',
      brother: 'male',
      sister: 'female',
      son_in_law: 'male',
      daughter_in_law: 'female',
      grandson: 'male',
      granddaughter: 'female',
      other_relative: null,
      not_related: null,
    });
  });

  it('is not chosen before there is a relation, nor by a word that is no relation', () => {
    expect(presets({}, [], TODAY)).toEqual({ lives_where: 'here' });
    expect(presets({ relation: null }, [], TODAY)).toEqual({ lives_where: 'here' });
    expect(presets({ relation: 'constructor' }, [], TODAY)).toEqual({ lives_where: 'here' });
  });
});

describe('the one who answers', () => {
  it('is the head from 18 years on, by the age or the date', () => {
    const who = (birth: { age: number } | { birth_date: string }) =>
      presets({}, [person('p0', { relation: 'mother' }), head(birth)], TODAY).respondent;
    expect(who({ age: 18 })).toBe('p1');
    expect(who({ age: 17 })).toBeUndefined();
    expect(who({ birth_date: '2009-03-08' })).toBe('p1');
    expect(who({ birth_date: '2009-03-09' })).toBeUndefined();
  });

  it('is nobody while there is no head, or the age of the head is not known', () => {
    expect(presets({}, [person('p0', { relation: 'mother', birth: { age: 60 } })], TODAY)).toEqual({
      lives_where: 'here',
    });
    expect(presets({}, [person('p1', { relation: 'head' })], TODAY)).toEqual({
      lives_where: 'here',
    });
  });
});

it('chooses nothing else in advance: three questions of version 1, whatever the relation', () => {
  const chosen = RELATIONS.flatMap((relation) =>
    [5, 17, 18, 70].flatMap((age) => {
      const members = [head({ age }), person('p2', { relation, birth: { age } })];
      expect(ageOn({ age }, TODAY)).toBe(age);
      return Object.entries(presets({ relation, birth: { age } }, members, TODAY));
    }),
  );
  expect([...new Set(chosen.map(([code]) => code))].sort()).toEqual([
    ...['gender', 'lives_where', 'respondent'],
  ]);
  for (const [code, answer] of chosen) {
    const { options, type } = question(VERSION_1, code);
    if (type === 'member_ref') expect(answer).toBe('p1');
    else expect(options?.map((option) => option.code)).toContain(answer);
  }
});
