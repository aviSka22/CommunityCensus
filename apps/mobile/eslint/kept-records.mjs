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

/** A table as SQL may write it: also with the name of its file before it, and in quotes. */
const table = (names) => String.raw`(main\s*\.\s*)?["\[]?(${names})\b["\]]?`;
const UPDATE = String.raw`\bUPDATE\s+(OR\s+\w+\s+)?`;
/** Rows go only from a table that is called by its plain name, so that everybody sees which. */
const from = (names) => String.raw`/\bDELETE\s+FROM\s+(${names})\b/i`;
const PLACES = 'place_word|place_alias|place_staging|alias_staging';
const DROP = String.raw`\bDROP\s+(TABLE|TRIGGER|INDEX|VIEW|COLUMN)\b`;
/** What the newest change of the phone's file has added. Nobody has saved any of it. */
const NEWEST = [
  ...['revision_only_trimmed', 'trim_permit', 'phone_event_out', 'trimmed_at', 'resend_rev'],
  ...['server_status_reason', 'server_status_ledger_no'],
].join('|');

const ONE_FILE_EACH = [
  {
    // Inside Save, by a decline, by a discard, or when nothing was given in it (S13).
    files: ['src/services/record-store/draft-rows.ts'],
    refused: [from('draft')],
    message: DRAFT,
  },
  {
    // The list of places holds no record: it is a file of its own, and the server has all of it
    // (S14). What the search reads and what is put aside may go. A place itself never does, there
    // either, because a record may hold it.
    files: ['src/services/places/update.ts'],
    refused: [from(PLACES), String.raw`/\bREPLACE\s+INTO\s+(${PLACES})\b/i`],
    message: KEPT,
  },
  {
    // What households are compared by only repeats what they say (S15).
    files: ['src/services/record-store/household-keys.ts'],
    refused: [from('household_key')],
    message: KEPT,
  },
  {
    // Whether a district wants the location is the server's to say (S15).
    files: ['src/services/form-engine/definitions/store.ts'],
    refused: [from('location_rule')],
    message: KEPT,
  },
  {
    // It asks for the evidence of every move (S16). The tests of the storage put a household there
    // without a store above it.
    files: ['src/services/record-store/moves.ts', 'src/storage/testing.ts'],
    refused: [
      String.raw`/\bINSERT\s+(OR\s+\w+\s+)?INTO\s+${table('record')}/i`,
      // What is set stands behind SET or behind a comma. Or its name comes from somewhere else.
      String.raw`/${UPDATE}${table('record')}(\s+(AS\s+)?\w+)?\s+SET\s*(\(|([^;]*,\s*)?(["\[]?state["\]]?\s*=|$))/i`,
    ],
    message: STATE,
  },
  {
    // Eight days after the server said that it has the event. No household is in one (S17).
    files: ['src/services/sync/events-out.ts'],
    refused: [from('phone_event_out')],
    message: EVENT,
  },
  {
    // The one guarded trim (S17).
    files: ['src/services/sync/trim.ts'],
    refused: [from('revision')],
    message: KEPT,
  },
  {
    files: ['src/services/sync/trim.ts'],
    refused: [String.raw`/(\bINTO\s+|${UPDATE}|\bDELETE\s+FROM\s+)${table('trim_permit')}/i`],
    message: PERMIT,
  },
  {
    // It puts the guard of the trim in the place of this one, in the same transaction (S17).
    files: ['src/storage/migrations/0007-checkin.ts'],
    refused: [String.raw`/\bDROP\s+TRIGGER\s+revision_never_deleted\b/i`],
    message: KEPT,
  },
  {
    // A test build takes the newest change of the file back, and its next start makes it (S17).
    files: ['src/dev/self-check/way-back.ts'],
    refused: [String.raw`/${DROP}\s+(${NEWEST})\b/i`],
    message: KEPT,
  },
];

const REMOVED = `draft|${PLACES}|household_key|location_rule|phone_event_out|revision|trim_permit`;
/** Beside the statements above, these are refused in every file. */
const REFUSED = [
  String.raw`/\bDELETE\s+FROM\b(?!\s+(${REMOVED})\b)/i`,
  `/${UPDATE}${table('revision|receipt')}/i`,
  // The name of the table comes from somewhere else, so nobody can see which one it is.
  String.raw`/(?<!BEFORE\s)\bUPDATE\s+(OR\s+\w+\s+)?$/i`,
  String.raw`/\bREPLACE\s+INTO\b(?!\s+(${PLACES})\b)/i`,
  // Any other form of it, such as UPDATE OR REPLACE.
  String.raw`/\bOR\s+REPLACE\b(?!\s+INTO\b)/i`,
  String.raw`/${DROP}(?!\s+(revision_never_deleted|${NEWEST})\b)/i`,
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
