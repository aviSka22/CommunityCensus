/** @jest-environment node */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { complaints } from './lint-fixture';

const FIXTURE = 'removes-records.ts';
const lines = readFileSync(path.join(__dirname, 'fixtures', FIXTURE), 'utf8').split('\n');
/** The numbers of the lines that stand in the list of this name. */
function linesOf(name: string): number[] {
  const first = lines.findIndex((line) => line.startsWith(`export const ${name} =`)) + 1;
  const end = lines.indexOf('];', first);
  return Array.from({ length: end - first }, (_, at) => first + 1 + at);
}
const refused = linesOf('refused');
const changesPlaces = linesOf('changesPlaces');
const removesDraft = lines.findIndex((line) => line.includes('removesDraft')) + 1;
const removesKey = lines.findIndex((line) => line.includes('removesKey')) + 1;
const removesRules = lines.findIndex((line) => line.includes('removesRules')) + 1;
const writesState = linesOf('writesState');
/** It writes a household with its state, and would take away the one that is there. */
const replaces = lines.findIndex((line) => line.includes('REPLACE INTO record')) + 1;

/** The lines that are refused where this file stands, for each of the three reasons. */
function refusedAt(asPath: string) {
  const found = complaints(FIXTURE, asPath);
  const saying = (words: string) => [
    ...new Set(found.filter(({ message }) => message.includes(words)).map(({ line }) => line)),
  ];
  const saved = saying('saved record is never removed');
  const drafts = saying('A draft goes only');
  const states = saying('written by applyMove alone');
  const all = [...saved, ...drafts, ...states];
  expect(found.every(({ line }) => all.includes(line))).toBe(true);
  return { saved, drafts, states };
}

describe('SQL that would remove or change what was saved', () => {
  it('is refused in every form, and only that', () => {
    const { saved } = refusedAt('src/services/record-store/example.ts');
    expect(refused).toHaveLength(15);
    expect(changesPlaces).toHaveLength(3);
    expect(saved).toEqual([...changesPlaces, removesKey, removesRules, ...refused]);
  });

  it('is refused in the one file that may remove a draft too', () => {
    const { saved, drafts } = refusedAt('src/services/record-store/draft-rows.ts');
    expect(saved).toEqual([...changesPlaces, removesKey, removesRules, ...refused]);
    expect(drafts).toEqual([]);
  });

  it('is refused in the one file that changes the list of places too, drafts among it', () => {
    const { saved, drafts } = refusedAt('src/services/places/update.ts');
    expect(saved).toEqual([removesDraft, removesDraft + 1, removesKey, removesRules, ...refused]);
    expect(drafts).toEqual([]);
    expect(refusedAt('src/services/places/store.ts').saved).toEqual([
      ...changesPlaces,
      removesKey,
      removesRules,
      ...refused,
    ]);
  });

  it.each([
    ['what households are compared by', 'record-store/household-keys.ts', removesRules],
    ['the rules for the location', 'form-engine/definitions/store.ts', removesKey],
  ])('is refused in the one file that keeps %s, drafts among it', (_what, file, ofTheOther) => {
    const { saved, drafts } = refusedAt(`src/services/${file}`);
    expect(saved).toEqual([
      removesDraft,
      removesDraft + 1,
      ...changesPlaces,
      ofTheOther,
      ...refused,
    ]);
    expect(drafts).toEqual([]);
  });

  it.each(['src/services/record-store/drafts.ts', 'src/services/collection/flow.ts', 'src/x.ts'])(
    'removes no draft in %s',
    (asPath) => {
      const { drafts } = refusedAt(asPath);
      // Those two lines, and the one that removes a receipt behind it.
      const both = refused.filter((line) => lines[line - 1]?.includes('DELETE FROM draft'));
      expect(both).toHaveLength(1);
      expect(drafts).toEqual([removesDraft, removesDraft + 1, ...both]);
    },
  );

  it.each([
    'src/services/record-store/sending.ts',
    'src/services/record-store/draft-rows.ts',
    'src/services/record-store/household-keys.ts',
    'src/services/form-engine/definitions/store.ts',
    'src/services/places/update.ts',
    'src/services/sync/sender.ts',
    'src/x.ts',
  ])('writes no state in %s', (asPath) => {
    expect(writesState).toHaveLength(10);
    expect(refusedAt(asPath).states).toEqual([...writesState, replaces]);
  });

  it.each([
    ['the one file that asks for the evidence', 'src/services/record-store/moves.ts'],
    ['what the tests of the storage share', 'src/storage/testing.ts'],
  ])('writes the state in %s, and removes nothing there', (_what, asPath) => {
    const { saved, drafts, states } = refusedAt(asPath);
    expect(states).toEqual([]);
    expect(saved).toEqual([...changesPlaces, removesKey, removesRules, ...refused]);
    expect(drafts).toContain(removesDraft);
  });

  it('is left to the tests, which prove that the database refuses it too', () => {
    expect(complaints(FIXTURE, 'src/storage/example.test.ts')).toEqual([]);
  });
});
