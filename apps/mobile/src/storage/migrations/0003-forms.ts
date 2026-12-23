import type { Step } from './runner';

/**
 * The versions of the form that this phone holds, and how far it has asked the server for them. A
 * form that was begun on a version is finished on it, so none is ever deleted. The status is kept
 * as the server said it: this build does not use one that it does not know.
 */
export const forms: Step = {
  to: 3,
  statements: [
    `CREATE TABLE form_definition (
      version_no INTEGER NOT NULL PRIMARY KEY,
      status TEXT NOT NULL,
      starts_at TEXT,
      definition_text TEXT NOT NULL,
      definition_hash TEXT NOT NULL,
      change_seq INTEGER NOT NULL,
      fetched_at TEXT
    ) STRICT`,
    `CREATE TRIGGER form_definition_never_deleted BEFORE DELETE ON form_definition
     BEGIN SELECT RAISE(ABORT, 'never deleted'); END`,
    `CREATE TABLE form_state (
      only_row INTEGER NOT NULL PRIMARY KEY CHECK (only_row = 1),
      marker INTEGER NOT NULL,
      test_group INTEGER NOT NULL CHECK (test_group IN (0, 1))
    ) STRICT`,
    'INSERT INTO form_state (only_row, marker, test_group) VALUES (1, 0, 0)',
  ],
};
