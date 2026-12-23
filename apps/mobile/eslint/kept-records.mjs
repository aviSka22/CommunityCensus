/**
 * Nothing saved is ever removed or changed (CLAUDE.md, rules 1 and 2). The database refuses it by
 * its triggers; this refuses the SQL that would try, or that would take the triggers away.
 *
 * Only a draft is ever deleted, and by one file: inside Save, by a decline, by a discard, or when
 * nothing was given in it (S13). S17 adds the one guarded trim, and changes this list with it.
 *
 * The list of places holds no record: it is a file of its own, and the server has all of it (S14).
 * One file changes it, and may take away what the search reads and what it has put aside. A place
 * itself is never taken away there either, because a record may hold it.
 *
 * What households are compared by only repeats what they say, and one file keeps it (S15). Whether a
 * district wants the location is the server's to say, and one file keeps what it said (S15).
 */
const KEPT = 'A saved record is never removed, replaced or changed: write a new row.';
const DRAFT = 'A draft goes only by the ways out in draft-erase.ts, and by Save.';

const ERASES_DRAFTS = 'src/services/record-store/draft-rows.ts';
const CHANGES_PLACES = 'src/services/places/update.ts';
const KEEPS_KEYS = 'src/services/record-store/household-keys.ts';
const KEEPS_RULES = 'src/services/form-engine/definitions/store.ts';

const DELETE = String.raw`/\bDELETE\s+FROM\b(?!\s+draft\b)/i`;
const REPLACE = String.raw`/\b(OR\s+REPLACE|REPLACE\s+INTO)\b/i`;
const REFUSED = [
  String.raw`/\bUPDATE\s+(OR\s+\w+\s+)?(revision|receipt)\b/i`,
  // The name of the table comes from somewhere else, so nobody can see which one it is.
  String.raw`/(?<!BEFORE\s)\bUPDATE\s+(OR\s+\w+\s+)?$/i`,
  String.raw`/\bDROP\s+(TABLE|TRIGGER|INDEX|VIEW|COLUMN)\b/i`,
];
const OF_PLACES = String.raw`(place_word|place_alias|place_staging|alias_staging)\b`;

const refusing = (pattern, message) => [
  { selector: `Literal[value=${pattern}]`, message },
  { selector: `TemplateElement[value.raw=${pattern}]`, message },
];
const always = [...REFUSED, DELETE, REPLACE].flatMap((pattern) => refusing(pattern, KEPT));
const exceptOfPlaces = [
  ...REFUSED,
  String.raw`/\bDELETE\s+FROM\b(?!\s+${OF_PLACES})/i`,
  String.raw`/\bREPLACE\s+INTO\b(?!\s+${OF_PLACES})/i`,
  // Any other form of it, such as UPDATE OR REPLACE.
  String.raw`/\bOR\s+REPLACE\b(?!\s+INTO\b)/i`,
].flatMap((pattern) => refusing(pattern, KEPT));
const exceptOf = (table) =>
  [...REFUSED, String.raw`/\bDELETE\s+FROM\b(?!\s+${table}\b)/i`, REPLACE].flatMap((pattern) =>
    refusing(pattern, KEPT),
  );
const elsewhere = refusing(String.raw`/\bDELETE\s+FROM\s+draft\b/i`, DRAFT);

export default [
  {
    name: 'communitycensus/kept-records',
    files: ['src/**/*.ts'],
    ignores: ['**/*.test.ts', ERASES_DRAFTS, CHANGES_PLACES, KEEPS_KEYS, KEEPS_RULES],
    rules: { 'no-restricted-syntax': ['error', ...always, ...elsewhere] },
  },
  {
    name: 'communitycensus/kept-records/drafts',
    files: [ERASES_DRAFTS],
    rules: { 'no-restricted-syntax': ['error', ...always] },
  },
  {
    name: 'communitycensus/kept-records/places',
    files: [CHANGES_PLACES],
    rules: { 'no-restricted-syntax': ['error', ...exceptOfPlaces] },
  },
  {
    name: 'communitycensus/kept-records/household-keys',
    files: [KEEPS_KEYS],
    rules: { 'no-restricted-syntax': ['error', ...exceptOf('household_key')] },
  },
  {
    name: 'communitycensus/kept-records/location-rules',
    files: [KEEPS_RULES],
    rules: { 'no-restricted-syntax': ['error', ...exceptOf('location_rule')] },
  },
];
