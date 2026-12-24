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
 *
 * The state of a household is written in one file, which asks for the evidence of every move (S16).
 */
const KEPT = 'A saved record is never removed, replaced or changed: write a new row.';
const DRAFT = 'A draft goes only by the ways out in draft-erase.ts, and by Save.';
const STATE = 'The state of a household is written by applyMove alone, with the evidence for it.';

const ERASES_DRAFTS = 'src/services/record-store/draft-rows.ts';
const CHANGES_PLACES = 'src/services/places/update.ts';
const KEEPS_KEYS = 'src/services/record-store/household-keys.ts';
const KEEPS_RULES = 'src/services/form-engine/definitions/store.ts';
const MAKES_MOVES = 'src/services/record-store/moves.ts';
/** The tests of the storage put a household there without a store above it. */
const TESTS_STORAGE = 'src/storage/testing.ts';

/** A table as SQL may write it: also with the name of its file before it, and in quotes. */
const table = (names) => String.raw`(main\s*\.\s*)?["\[]?(${names})\b["\]]?`;
const UPDATE = String.raw`\bUPDATE\s+(OR\s+\w+\s+)?`;

const DELETE = String.raw`/\bDELETE\s+FROM\b(?!\s+draft\b)/i`;
const REPLACE = String.raw`/\b(OR\s+REPLACE|REPLACE\s+INTO)\b/i`;
const REFUSED = [
  `/${UPDATE}${table('revision|receipt')}/i`,
  // The name of the table comes from somewhere else, so nobody can see which one it is.
  String.raw`/(?<!BEFORE\s)\bUPDATE\s+(OR\s+\w+\s+)?$/i`,
  String.raw`/\bDROP\s+(TABLE|TRIGGER|INDEX|VIEW|COLUMN)\b/i`,
];
const OF_PLACES = String.raw`(place_word|place_alias|place_staging|alias_staging)\b`;
const WRITES_STATE = [
  String.raw`/\bINSERT\s+(OR\s+\w+\s+)?INTO\s+${table('record')}/i`,
  // What is set stands behind SET or behind a comma. Or its name comes from somewhere else.
  String.raw`/${UPDATE}${table('record')}(\s+(AS\s+)?\w+)?\s+SET\s*(\(|([^;]*,\s*)?(["\[]?state["\]]?\s*=|$))/i`,
];

const refusing = (patterns, message) =>
  patterns.flatMap((pattern) => [
    { selector: `Literal[value=${pattern}]`, message },
    { selector: `TemplateElement[value.raw=${pattern}]`, message },
  ]);
const always = refusing([...REFUSED, DELETE, REPLACE], KEPT);
const exceptOfPlaces = refusing(
  [
    ...REFUSED,
    String.raw`/\bDELETE\s+FROM\b(?!\s+${OF_PLACES})/i`,
    String.raw`/\bREPLACE\s+INTO\b(?!\s+${OF_PLACES})/i`,
    // Any other form of it, such as UPDATE OR REPLACE.
    String.raw`/\bOR\s+REPLACE\b(?!\s+INTO\b)/i`,
  ],
  KEPT,
);
const exceptOf = (name) =>
  refusing([...REFUSED, String.raw`/\bDELETE\s+FROM\b(?!\s+${name}\b)/i`, REPLACE], KEPT);
const drafts = refusing([String.raw`/\bDELETE\s+FROM\s+draft\b/i`], DRAFT);
const states = refusing(WRITES_STATE, STATE);

export default [
  {
    name: 'communitycensus/kept-records',
    files: ['src/**/*.ts'],
    ignores: [
      '**/*.test.ts',
      ...[ERASES_DRAFTS, CHANGES_PLACES, KEEPS_KEYS, KEEPS_RULES, MAKES_MOVES, TESTS_STORAGE],
    ],
    rules: { 'no-restricted-syntax': ['error', ...always, ...drafts, ...states] },
  },
  {
    name: 'communitycensus/kept-records/drafts',
    files: [ERASES_DRAFTS],
    rules: { 'no-restricted-syntax': ['error', ...always, ...states] },
  },
  {
    name: 'communitycensus/kept-records/moves',
    files: [MAKES_MOVES, TESTS_STORAGE],
    rules: { 'no-restricted-syntax': ['error', ...always, ...drafts] },
  },
  {
    name: 'communitycensus/kept-records/places',
    files: [CHANGES_PLACES],
    rules: { 'no-restricted-syntax': ['error', ...exceptOfPlaces, ...states] },
  },
  {
    name: 'communitycensus/kept-records/household-keys',
    files: [KEEPS_KEYS],
    rules: { 'no-restricted-syntax': ['error', ...exceptOf('household_key'), ...states] },
  },
  {
    name: 'communitycensus/kept-records/location-rules',
    files: [KEEPS_RULES],
    rules: { 'no-restricted-syntax': ['error', ...exceptOf('location_rule'), ...states] },
  },
];
