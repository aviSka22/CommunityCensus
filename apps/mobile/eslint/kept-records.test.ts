/** @jest-environment node */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { complaints } from './lint-fixture';

const FIXTURE = 'removes-records.ts';
const lines = readFileSync(path.join(__dirname, 'fixtures', FIXTURE), 'utf8').split('\n');
const firstRefused = lines.findIndex((line) => line.includes('refused')) + 2;
const refused = lines
  .map((_line, at) => at + 1)
  .slice(firstRefused - 1)
  .filter((line) => /^ {2}\S/.test(lines[line - 1] ?? ''));
const removesDraft = lines.findIndex((line) => line.includes('removesDraft')) + 1;
const writesState = lines
  .slice(
    0,
    lines.findIndex((line) => line.includes('allowed =')),
  )
  .flatMap((line, at) => (/^ {2}\S/.test(line) ? [at + 1] : []));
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
    expect(refused).toHaveLength(14);
    expect(saved).toEqual(refused);
  });

  it('is refused in the one file that may remove a draft too', () => {
    const { saved, drafts } = refusedAt('src/services/record-store/draft-rows.ts');
    expect(saved).toEqual(refused);
    expect(drafts).toEqual([]);
  });

  it.each(['src/services/record-store/drafts.ts', 'src/services/collection/flow.ts', 'src/x.ts'])(
    'removes no draft in %s',
    (asPath) => {
      const { drafts } = refusedAt(asPath);
      // The one line, and the one that removes a receipt behind it.
      const both = refused.filter((line) => lines[line - 1]?.includes('DELETE FROM draft'));
      expect(both).toHaveLength(1);
      expect(drafts).toEqual([removesDraft, ...both]);
    },
  );

  it.each([
    'src/services/record-store/sending.ts',
    'src/services/record-store/draft-rows.ts',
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
    expect(saved).toEqual(refused);
    expect(drafts).toContain(removesDraft);
  });

  it('is left to the tests, which prove that the database refuses it too', () => {
    expect(complaints(FIXTURE, 'src/storage/example.test.ts')).toEqual([]);
  });
});
