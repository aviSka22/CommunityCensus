/**
 * Nothing saved is ever removed or changed (CLAUDE.md, rules 1 and 2). The database refuses it by
 * its triggers; this refuses the SQL that would try, or that would take the triggers away.
 *
 * Only a draft is ever deleted, and by one statement in one file: inside Save, by a decline, by a
 * discard, or when nothing was given in it (S13). So is an event eight days after the server said
 * that it has it: it is about the phone, and no household is in it (S17). S17 adds the one guarded
 * trim, and changes this list with it.
 *
 * The state of a household is written in one file, which asks for the evidence of every move (S16).
 */
const KEPT = 'A saved record is never removed, replaced or changed: write a new row.';
const DRAFT = 'A draft goes only by the ways out in draft-erase.ts, and by Save.';
const STATE = 'The state of a household is written by applyMove alone, with the evidence for it.';
const EVENT = 'What the phone has to tell the server goes only by applyEventsAck in events-out.ts.';

const ERASES_DRAFTS = 'src/services/record-store/draft-rows.ts';
const MAKES_MOVES = 'src/services/record-store/moves.ts';
const TELLS_EVENTS = 'src/services/sync/events-out.ts';
/** The tests of the storage put a household there without a store above it. */
const TESTS_STORAGE = 'src/storage/testing.ts';

const REFUSED = [
  String.raw`/\bDELETE\s+FROM\b(?!\s+(draft|phone_event_out)\b)/i`,
  String.raw`/\bUPDATE\s+(OR\s+\w+\s+)?(revision|receipt)\b/i`,
  // The name of the table comes from somewhere else, so nobody can see which one it is.
  String.raw`/(?<!BEFORE\s)\bUPDATE\s+(OR\s+\w+\s+)?$/i`,
  String.raw`/\b(OR\s+REPLACE|REPLACE\s+INTO)\b/i`,
  String.raw`/\bDROP\s+(TABLE|TRIGGER|INDEX|VIEW|COLUMN)\b/i`,
];
const WRITES_STATE = [
  String.raw`/\bINSERT\s+(OR\s+\w+\s+)?INTO\s+record\b/i`,
  // What is set stands behind SET or behind a comma. Or its name comes from somewhere else.
  String.raw`/\bUPDATE\s+(OR\s+\w+\s+)?record\s+SET\s*(\(|([^;]*,\s*)?(state\s*=|$))/i`,
];

const refusing = (patterns, message) =>
  patterns.flatMap((pattern) => [
    { selector: `Literal[value=${pattern}]`, message },
    { selector: `TemplateElement[value.raw=${pattern}]`, message },
  ]);
const always = refusing(REFUSED, KEPT);
const drafts = refusing([String.raw`/\bDELETE\s+FROM\s+draft\b/i`], DRAFT);
const events = refusing([String.raw`/\bDELETE\s+FROM\s+phone_event_out\b/i`], EVENT);
const states = refusing(WRITES_STATE, STATE);

const refuse = (...refused) => ({
  'no-restricted-syntax': ['error', ...always, ...refused.flat()],
});

export default [
  {
    name: 'communitycensus/kept-records',
    files: ['src/**/*.ts'],
    ignores: ['**/*.test.ts', ERASES_DRAFTS, MAKES_MOVES, TELLS_EVENTS, TESTS_STORAGE],
    rules: refuse(drafts, events, states),
  },
  {
    name: 'communitycensus/kept-records/drafts',
    files: [ERASES_DRAFTS],
    rules: refuse(events, states),
  },
  {
    name: 'communitycensus/kept-records/moves',
    files: [MAKES_MOVES, TESTS_STORAGE],
    rules: refuse(drafts, events),
  },
  {
    name: 'communitycensus/kept-records/events',
    files: [TELLS_EVENTS],
    rules: refuse(drafts, states),
  },
];
