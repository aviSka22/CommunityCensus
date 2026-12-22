/** @jest-environment node */
import { TODAY } from '@/services/form-engine/testing';
import type { DraftContent } from '@/services/record-store/types';

import { nameHead, withHeadOnce } from './head-member';

const ID = 'the-id-of-the-head';
const NOBODY: DraftContent = { answers: { land: 'none' }, persons: [] };
const HEAD = {
  id: ID,
  answers: { name: 'S', relation: 'head', lives_where: 'here' },
  presets: ['lives_where'],
};

describe('the name of the head', () => {
  it('makes the first person with its first letter, and stands on that person alone', () => {
    const first = nameHead('S', ID, TODAY)(NOBODY);
    expect(first).toEqual({ answers: { land: 'none' }, persons: [HEAD] });
    const more = nameHead('Sample', ID, TODAY)(first);
    expect(more).toEqual({
      answers: { land: 'none' },
      persons: [{ ...HEAD, answers: { ...HEAD.answers, name: 'Sample' } }],
      presets: undefined,
    });
  });

  it('makes nobody while it is blank, and keeps the person when it is blank again', () => {
    expect(nameHead(' ', ID, TODAY)(NOBODY)).toMatchObject({
      answers: { land: 'none', head_name: ' ' },
      persons: [],
    });
    const aged = { ...HEAD, answers: { ...HEAD.answers, birth: { age: 40 } } };
    const cleared = nameHead('', ID, TODAY)({ answers: {}, persons: [aged] });
    expect(cleared.answers).toEqual({});
    expect(cleared.persons).toMatchObject([{ id: ID, answers: { name: '', birth: { age: 40 } } }]);
  });

  it('is the same person when the storage is asked twice, and always the first', () => {
    const name = nameHead('S', ID, TODAY);
    expect(name(name(NOBODY)).persons).toEqual([HEAD]);
    const others = { ...NOBODY, persons: [{ id: 'p2', answers: { lives_where: 'here' } }] };
    expect(name(others).persons.map(({ id }) => id)).toEqual([ID, 'p2']);
  });
});

describe('content that holds the name with the household', () => {
  it('as a draft of Phase 1 does, gets its first person', () => {
    const draft = { answers: { land: 'none', head_name: 'S' }, persons: [] };
    expect(withHeadOnce(ID, TODAY)(draft)).toEqual({ answers: { land: 'none' }, persons: [HEAD] });
  });

  it('as a record does, keeps the head who is there', () => {
    const head = { id: 'p1', answers: { name: 'Sample', relation: 'head' } };
    const record = { answers: { head_name: 'Sample' }, persons: [head] };
    const once = withHeadOnce(ID, TODAY)(record);
    expect(once.answers).toEqual({});
    expect(once.persons).toMatchObject([head]);
    // The name on the head is the one that counts.
    const other = { answers: { head_name: 'Another sample' }, persons: [head] };
    expect(withHeadOnce(ID, TODAY)(other)).toEqual(once);
    // Whoever has no name yet gets it.
    const nameless = { id: 'p1', answers: { relation: 'head' } };
    expect(withHeadOnce(ID, TODAY)({ ...record, persons: [nameless] }).persons).toMatchObject([
      head,
    ]);
  });

  it('is left as it is where there is no name, or nobody of those there is the head', () => {
    const blank = { answers: { head_name: '' }, persons: [] };
    const headless = {
      answers: { head_name: 'Sample' },
      persons: [{ id: 'p2', answers: { relation: 'son' } }],
    };
    for (const content of [NOBODY, blank, headless]) {
      expect(withHeadOnce(ID, TODAY)(content)).toBe(content);
    }
  });
});
