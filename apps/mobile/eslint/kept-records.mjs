/**
 * Nothing saved is ever removed or changed (CLAUDE.md, rules 1 and 2). The database refuses it by
 * its triggers; this refuses the SQL that would try, or that would take the triggers away.
 *
 * What is ever written or removed beside that has one file, which knows when it may be. Every other
 * file is refused it.
 */
const KEPT = 'A saved record is never removed, replaced or changed: write a new row.';
const DRAFT = 'A draft goes only by the ways out in draft-erase.ts, and by Save.';
const STATE = 'The state of a household is written by applyMove alone, with the evidence for it.';
const EVENT = 'What the phone has to tell the server goes only by applyEventsAck in events-out.ts.';
const PERMIT = 'Only trim.ts permits that the bytes of a household go, and takes the permit back.';

const ONE_FILE_EACH = [
  {
    // Inside Save, by a decline, by a discard, or when nothing was given in it (S13).
    files: ['src/services/record-store/draft-rows.ts'],
    refused: [String.raw`/\bDELETE\s+FROM\s+draft\b/i`],
    message: DRAFT,
  },
  {
    // It asks for the evidence of every move (S16). The tests of the storage put a household there
    // without a store above it.
    files: ['src/services/record-store/moves.ts', 'src/storage/testing.ts'],
    refused: [
      String.raw`/\bINSERT\s+(OR\s+\w+\s+)?INTO\s+record\b/i`,
      // What is set stands behind SET or behind a comma. Or its name comes from somewhere else.
      String.raw`/\bUPDATE\s+(OR\s+\w+\s+)?record\s+SET\s*(\(|([^;]*,\s*)?(state\s*=|$))/i`,
    ],
    message: STATE,
  },
  {
    // Eight days after the server said that it has the event. No household is in one (S17).
    files: ['src/services/sync/events-out.ts'],
    refused: [String.raw`/\bDELETE\s+FROM\s+phone_event_out\b/i`],
    message: EVENT,
  },
  {
    // The one guarded trim (S17).
    files: ['src/services/sync/trim.ts'],
    refused: [String.raw`/\bDELETE\s+FROM\s+revision\b/i`],
    message: KEPT,
  },
  {
    files: ['src/services/sync/trim.ts'],
    refused: [String.raw`/\b(INTO|UPDATE(\s+OR\s+\w+)?|DELETE\s+FROM)\s+trim_permit\b/i`],
    message: PERMIT,
  },
  {
    // It puts the guard of the trim in the place of this one, in the same transaction (S17).
    files: ['src/storage/migrations/0007-checkin.ts'],
    refused: [String.raw`/\bDROP\s+TRIGGER\s+revision_never_deleted\b/i`],
    message: KEPT,
  },
];

/** Beside the statements above, these are refused in every file. */
const REFUSED = [
  String.raw`/\bDELETE\s+FROM\b(?!\s+(draft|phone_event_out|revision|trim_permit)\b)/i`,
  String.raw`/\bUPDATE\s+(OR\s+\w+\s+)?(revision|receipt)\b/i`,
  // The name of the table comes from somewhere else, so nobody can see which one it is.
  String.raw`/(?<!BEFORE\s)\bUPDATE\s+(OR\s+\w+\s+)?$/i`,
  String.raw`/\b(OR\s+REPLACE|REPLACE\s+INTO)\b/i`,
  String.raw`/\bDROP\s+(TABLE|TRIGGER|INDEX|VIEW|COLUMN)\b(?!\s+revision_never_deleted\b)/i`,
];

const refusing = ({ refused, message }) =>
  refused.flatMap((pattern) => [
    { selector: `Literal[value=${pattern}]`, message },
    { selector: `TemplateElement[value.raw=${pattern}]`, message },
  ]);
const refuse = (lists) => ({
  'no-restricted-syntax': [
    'error',
    ...[{ refused: REFUSED, message: KEPT }, ...lists].flatMap(refusing),
  ],
});
const named = [...new Set(ONE_FILE_EACH.flatMap(({ files }) => files))];

export default [
  {
    name: 'communitycensus/kept-records',
    files: ['src/**/*.ts'],
    ignores: ['**/*.test.ts', ...named],
    rules: refuse(ONE_FILE_EACH),
  },
  ...named.map((file) => ({
    name: `communitycensus/kept-records/${file}`,
    files: [file],
    rules: refuse(ONE_FILE_EACH.filter(({ files }) => !files.includes(file))),
  })),
];
