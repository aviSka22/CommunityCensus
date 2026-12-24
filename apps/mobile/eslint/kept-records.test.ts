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
const lineWith = (words: string) => lines.findIndex((line) => line.includes(words)) + 1;
const refused = linesOf('refused');
const permits = linesOf('permits');
const writesState = linesOf('writesState');
const removesDraft = lineWith('removesDraft');
const removesEvent = lineWith('removesEvent');
/** It writes a household with its state, and would take away the one that is there. */
const replaces = lineWith('REPLACE INTO record');

/** The lines that are refused where this file stands, for each of the five reasons. */
function refusedAt(asPath: string) {
  const found = complaints(FIXTURE, asPath);
  const saying = (words: string) => [
    ...new Set(found.filter(({ message }) => message.includes(words)).map(({ line }) => line)),
  ];
  const reasons = {
    saved: saying('saved record is never removed'),
    drafts: saying('A draft goes only'),
    events: saying('goes only by applyEventsAck'),
    states: saying('written by applyMove alone'),
    permits: saying('Only trim.ts permits'),
  };
  const all = Object.values(reasons).flat();
  expect(found.every(({ line }) => all.includes(line))).toBe(true);
  return reasons;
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

  it.each([
    ['the one file that trims', 'src/services/sync/trim.ts', "DELETE FROM revision'"],
    [
      'the one step that changes the guard',
      'src/storage/migrations/0007-checkin.ts',
      'DROP TRIGGER revision_never_deleted',
    ],
  ])('is refused in %s too, but for one statement', (_what, asPath, its) => {
    const others = refused.filter((line) => lines[line - 1]?.includes(its) === false);
    expect(others).toHaveLength(refused.length - 1);
    expect(refusedAt(asPath).saved).toEqual(others);
    for (const other of ['src/services/sync/secured.ts', 'src/storage/migrations/0008-next.ts']) {
      expect(refusedAt(other).saved).toEqual(refused);
    }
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
    expect(writesState).toHaveLength(7);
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

  it('removes what the server has heard in the one file that knows when, and nothing else there', () => {
    const { saved, drafts, events, states } = refusedAt('src/services/sync/events-out.ts');
    expect(events).toEqual([]);
    expect(saved).toEqual(refused);
    expect(drafts).toContain(removesDraft);
    expect(states).toEqual([...writesState, replaces]);
    for (const other of ['src/services/record-store/draft-rows.ts', 'src/services/sync/trim.ts']) {
      expect(refusedAt(other).events).toEqual([removesEvent]);
    }
  });

  it.each([
    'src/services/sync/send-again.ts',
    'src/services/record-store/moves.ts',
    'src/storage/migrations/0007-checkin.ts',
    'src/storage/testing.ts',
    'src/x.ts',
  ])('gives no permit to trim in %s', (asPath) => {
    expect(permits).toHaveLength(5);
    expect(refusedAt(asPath).permits).toEqual(permits);
  });

  it('gives a permit in the one file that trims, and writes no state there', () => {
    const { drafts, events, states, permits: found } = refusedAt('src/services/sync/trim.ts');
    expect(found).toEqual([]);
    expect(drafts).toContain(removesDraft);
    expect(events).toEqual([removesEvent]);
    expect(states).toEqual([...writesState, replaces]);
  });

  it('is left to the tests, which prove that the database refuses it too', () => {
    expect(complaints(FIXTURE, 'src/storage/example.test.ts')).toEqual([]);
  });
});
