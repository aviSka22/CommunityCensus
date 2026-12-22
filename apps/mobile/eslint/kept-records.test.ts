/** @jest-environment node */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { complaints } from './lint-fixture';

const FIXTURE = 'removes-records.ts';
const lines = readFileSync(path.join(__dirname, 'fixtures', FIXTURE), 'utf8').split('\n');
const firstRefused = lines.findIndex((line) => line.includes('refused')) + 2;

describe('SQL that would remove or change what was saved', () => {
  it('is refused in every form, and only that', () => {
    const found = complaints(FIXTURE, 'src/services/record-store/example.ts');
    expect(found.every(({ message }) => message.includes('never removed'))).toBe(true);
    const refused = lines
      .map((_line, at) => at + 1)
      .slice(firstRefused - 1)
      .filter((line) => /^ {2}\S/.test(lines[line - 1] ?? ''));
    expect(refused).toHaveLength(12);
    expect([...new Set(found.map(({ line }) => line))]).toEqual(refused);
  });

  it('is left to the tests, which prove that the database refuses it too', () => {
    expect(complaints(FIXTURE, 'src/storage/example.test.ts')).toEqual([]);
  });
});
