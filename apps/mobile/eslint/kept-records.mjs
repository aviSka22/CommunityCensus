/**
 * Nothing saved is ever removed or changed (CLAUDE.md, rules 1 and 2). The database refuses it by
 * its triggers; this refuses the SQL that would try, or that would take the triggers away.
 *
 * Only a draft is ever deleted: inside Save, when nothing was answered in it, and by S13's discard.
 * S17 adds the one guarded trim, and changes this list with it.
 */
const KEPT = 'A saved record is never removed, replaced or changed: write a new row.';

const REFUSED = [
  String.raw`/\bDELETE\s+FROM\b(?!\s+draft\b)/i`,
  String.raw`/\bUPDATE\s+(OR\s+\w+\s+)?(revision|receipt)\b/i`,
  // The name of the table comes from somewhere else, so nobody can see which one it is.
  String.raw`/(?<!BEFORE\s)\bUPDATE\s+(OR\s+\w+\s+)?$/i`,
  String.raw`/\b(OR\s+REPLACE|REPLACE\s+INTO)\b/i`,
  String.raw`/\bDROP\s+(TABLE|TRIGGER|INDEX|VIEW|COLUMN)\b/i`,
];

export default [
  {
    name: 'communitycensus/kept-records',
    files: ['src/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...REFUSED.flatMap((pattern) => [
          { selector: `Literal[value=${pattern}]`, message: KEPT },
          { selector: `TemplateElement[value.raw=${pattern}]`, message: KEPT },
        ]),
      ],
    },
  },
];
