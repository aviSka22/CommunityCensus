/**
 * Nothing saved is ever removed or changed (CLAUDE.md, rules 1 and 2). The database refuses it by
 * its triggers; this refuses the SQL that would try, or that would take the triggers away.
 *
 * Only a draft is ever deleted, and by one statement in one file: inside Save, by a decline, by a
 * discard, or when nothing was given in it (S13). S17 adds the one guarded trim, and changes this
 * list with it.
 */
const KEPT = 'A saved record is never removed, replaced or changed: write a new row.';
const DRAFT = 'A draft goes only by the ways out in draft-erase.ts, and by Save.';

const ERASES_DRAFTS = 'src/services/record-store/draft-rows.ts';

const REFUSED = [
  String.raw`/\bDELETE\s+FROM\b(?!\s+draft\b)/i`,
  String.raw`/\bUPDATE\s+(OR\s+\w+\s+)?(revision|receipt)\b/i`,
  // The name of the table comes from somewhere else, so nobody can see which one it is.
  String.raw`/(?<!BEFORE\s)\bUPDATE\s+(OR\s+\w+\s+)?$/i`,
  String.raw`/\b(OR\s+REPLACE|REPLACE\s+INTO)\b/i`,
  String.raw`/\bDROP\s+(TABLE|TRIGGER|INDEX|VIEW|COLUMN)\b/i`,
];

const refusing = (pattern, message) => [
  { selector: `Literal[value=${pattern}]`, message },
  { selector: `TemplateElement[value.raw=${pattern}]`, message },
];
const always = REFUSED.flatMap((pattern) => refusing(pattern, KEPT));
const elsewhere = refusing(String.raw`/\bDELETE\s+FROM\s+draft\b/i`, DRAFT);

export default [
  {
    name: 'communitycensus/kept-records',
    files: ['src/**/*.ts'],
    ignores: ['**/*.test.ts', ERASES_DRAFTS],
    rules: { 'no-restricted-syntax': ['error', ...always, ...elsewhere] },
  },
  {
    name: 'communitycensus/kept-records/drafts',
    files: [ERASES_DRAFTS],
    rules: { 'no-restricted-syntax': ['error', ...always] },
  },
];
