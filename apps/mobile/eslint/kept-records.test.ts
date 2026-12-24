/** @jest-environment node */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { complaints, type Complaint } from './lint-fixture';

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
const changesPlaces = linesOf('changesPlaces');
const permits = linesOf('permits');
const writesState = linesOf('writesState');
const removesDrafts = [lineWith('removesDraft'), lineWith('removesDraftsToo')];
const removesKey = lineWith('removesKey');
const removesRules = lineWith('removesRules');
const removesEvent = lineWith('removesEvent');
/** It writes a household with its state, and would take away the one that is there. */
const replaces = lineWith('REPLACE INTO record');
/** What only repeats something, and goes in one file each. Nothing saved is in any of it. */
const repeats = [...changesPlaces, removesKey, removesRules];
const saved = [...repeats, ...refused];

/** Each place is looked at once: the linter starts anew for every one. */
const seen = new Map<string, readonly Complaint[]>();
/** The lines that are refused where this file stands, for each of the five reasons. */
function refusedAt(asPath: string) {
  const found = seen.get(asPath) ?? complaints(FIXTURE, asPath);
  seen.set(asPath, found);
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
const without = (all: readonly number[], some: readonly number[]) =>
  all.filter((line) => !some.includes(line));

describe('SQL that would remove or change what was saved', () => {
  it('is refused in every form, and only that', () => {
    expect(refused).toHaveLength(18);
    expect(changesPlaces).toHaveLength(3);
    expect(refusedAt('src/services/record-store/example.ts').saved).toEqual(saved);
  });

  it.each<[string, string, readonly number[]]>([
    ['removes a draft', 'record-store/draft-rows.ts', []],
    ['changes the list of places', 'places/update.ts', changesPlaces],
    ['keeps what households are compared by', 'record-store/household-keys.ts', [removesKey]],
    ['keeps the rules for the location', 'form-engine/definitions/store.ts', [removesRules]],
    ['says what the server has heard', 'sync/events-out.ts', []],
    ['trims', 'sync/trim.ts', [lineWith("DELETE FROM revision'")]],
  ])('is refused in the one file that %s, but for its own', (_what, file, its) => {
    expect(refusedAt(`src/services/${file}`).saved).toEqual(without(saved, its));
    expect(refusedAt(`src/services/${file.replace(/[^/]+$/, 'other.ts')}`).saved).toEqual(saved);
  });

  it('is refused in the one step that changes the guard, but for that guard', () => {
    const guard = lineWith('DROP TRIGGER revision_never_deleted');
    const step = 'src/storage/migrations/0007-checkin.ts';
    expect(refusedAt(step).saved).toEqual(without(saved, [guard]));
    expect(refusedAt('src/storage/migrations/0008-next.ts').saved).toEqual(saved);
  });

  it('is refused where a test build takes the newest change back, but for what that change added', () => {
    const itsGuard = lineWith('DROP TRIGGER revision_only_trimmed');
    const file = 'src/dev/self-check/way-back.ts';
    expect(refusedAt(file).saved).toEqual(without(saved, [itsGuard]));
    expect(refusedAt('src/dev/self-check/structure.ts').saved).toEqual(saved);
  });

  it.each([
    ...['drafts.ts', 'household-keys.ts', 'moves.ts'].map(
      (file) => `services/record-store/${file}`,
    ),
    ...['places/update.ts', 'form-engine/definitions/store.ts', 'collection/flow.ts'].map(
      (file) => `services/${file}`,
    ),
    ...['services/sync/trim.ts', 'services/sync/events-out.ts', 'storage/testing.ts', 'x.ts'],
  ])('removes no draft in %s', (file) => {
    // Those two lines, and the one that removes a receipt behind it.
    const both = refused.filter((line) => lines[line - 1]?.includes('DELETE FROM draft'));
    expect(both).toHaveLength(1);
    expect(refusedAt(`src/${file}`).drafts).toEqual([...removesDrafts, ...both]);
    expect(refusedAt('src/services/record-store/draft-rows.ts').drafts).toEqual([]);
  });

  it.each([
    'src/services/record-store/sending.ts',
    'src/services/record-store/draft-rows.ts',
    'src/services/record-store/household-keys.ts',
    'src/services/form-engine/definitions/store.ts',
    'src/services/places/update.ts',
    'src/services/sync/sender.ts',
    'src/services/sync/events-out.ts',
    'src/services/sync/trim.ts',
    'src/x.ts',
  ])('writes no state in %s', (asPath) => {
    expect(writesState).toHaveLength(10);
    expect(refusedAt(asPath).states).toEqual([...writesState, replaces]);
  });

  it.each([
    ['the one file that asks for the evidence', 'src/services/record-store/moves.ts'],
    ['what the tests of the storage share', 'src/storage/testing.ts'],
  ])('writes the state in %s, and removes nothing there', (_what, asPath) => {
    const found = refusedAt(asPath);
    expect(found.states).toEqual([]);
    expect(found.saved).toEqual(saved);
  });

  it('removes what the server has heard in the one file that knows when', () => {
    expect(refusedAt('src/services/sync/events-out.ts').events).toEqual([]);
    for (const other of ['src/services/record-store/draft-rows.ts', 'src/services/sync/trim.ts']) {
      expect(refusedAt(other).events).toEqual([removesEvent]);
    }
  });

  it('gives a permit to trim in the one file that trims', () => {
    expect(refusedAt('src/services/sync/trim.ts').permits).toEqual([]);
  });

  it.each([
    'src/services/sync/send-again.ts',
    'src/services/record-store/moves.ts',
    'src/storage/migrations/0007-checkin.ts',
    'src/storage/testing.ts',
    'src/x.ts',
  ])('gives no permit to trim in %s', (asPath) => {
    expect(permits).toHaveLength(7);
    expect(refusedAt(asPath).permits).toEqual(permits);
  });

  it('is left to the tests, which prove that the database refuses it too', () => {
    expect(complaints(FIXTURE, 'src/storage/example.test.ts')).toEqual([]);
  });
});
