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

/** The lines that are refused where this file stands, for each of the two reasons. */
function refusedAt(asPath: string) {
  const found = complaints(FIXTURE, asPath);
  const saying = (words: string) => [
    ...new Set(found.filter(({ message }) => message.includes(words)).map(({ line }) => line)),
  ];
  const [saved, drafts] = [saying('saved record is never removed'), saying('A draft goes only')];
  expect(found.every(({ line }) => saved.includes(line) || drafts.includes(line))).toBe(true);
  return { saved, drafts };
}

describe('SQL that would remove or change what was saved', () => {
  it('is refused in every form, and only that', () => {
    const { saved } = refusedAt('src/services/record-store/example.ts');
    expect(refused).toHaveLength(12);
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
      // Those two lines, and the one that removes a receipt behind it.
      const both = refused.filter((line) => lines[line - 1]?.includes('DELETE FROM draft'));
      expect(both).toHaveLength(1);
      expect(drafts).toEqual([removesDraft, removesDraft + 1, ...both]);
    },
  );

  it('is left to the tests, which prove that the database refuses it too', () => {
    expect(complaints(FIXTURE, 'src/storage/example.test.ts')).toEqual([]);
  });
});
