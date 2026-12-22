import type { Step } from './runner';

/** An insert that replaces a row removes the old one, and no other trigger is asked. */
const neverReplaced = (table: string, sameRow: string) =>
  `CREATE TRIGGER ${table}_never_replaced BEFORE INSERT ON ${table}
   WHEN EXISTS (SELECT 1 FROM ${table} WHERE ${sameRow})
   BEGIN SELECT RAISE(ABORT, 'never replaced'); END`;
const neverDeleted = (table: string) =>
  `CREATE TRIGGER ${table}_never_deleted BEFORE DELETE ON ${table}
   BEGIN SELECT RAISE(ABORT, 'never deleted'); END`;
const neverUpdated = (table: string, ...columns: readonly string[]) =>
  `CREATE TRIGGER ${table}_never_updated
   BEFORE UPDATE ${columns.length > 0 ? `OF ${columns.join(', ')} ` : ''}ON ${table}
   BEGIN SELECT RAISE(ABORT, 'never changed'); END`;

/** The columns are described in docs/data-dictionary.md, "Phone database". */
export const initial: Step = {
  to: 1,
  statements: [
    `CREATE TABLE draft (
      record_id TEXT PRIMARY KEY,
      base_rev INTEGER NOT NULL,
      form_version INTEGER NOT NULL,
      step TEXT NOT NULL,
      answers TEXT NOT NULL,
      place TEXT,
      consent_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    ) STRICT`,
    `CREATE TABLE record (
      id TEXT PRIMARY KEY,
      reference TEXT NOT NULL UNIQUE,
      state TEXT NOT NULL CHECK (state IN ('saved', 'received', 'held', 'secured', 'trimmed')),
      latest_rev INTEGER NOT NULL,
      received_rev INTEGER,
      form_version INTEGER NOT NULL,
      head_name TEXT,
      village_id TEXT NOT NULL,
      first_saved_at TEXT NOT NULL,
      last_saved_at TEXT NOT NULL,
      stuck INTEGER NOT NULL DEFAULT 0 CHECK (stuck IN (0, 1)),
      change_not_sent INTEGER NOT NULL DEFAULT 0 CHECK (change_not_sent IN (0, 1)),
      hold_reason TEXT,
      server_status TEXT,
      trim_at TEXT
    ) STRICT`,
    'CREATE INDEX record_by_state ON record (state, first_saved_at)',
    neverDeleted('record'),
    neverUpdated('record', 'id', 'reference'),
    neverReplaced('record', 'id = NEW.id OR reference = NEW.reference'),
    `CREATE TABLE revision (
      record_id TEXT NOT NULL,
      rev INTEGER NOT NULL,
      bytes BLOB NOT NULL,
      hash TEXT NOT NULL,
      form_version INTEGER NOT NULL,
      saved_at TEXT NOT NULL,
      PRIMARY KEY (record_id, rev)
    ) STRICT`,
    neverUpdated('revision'),
    neverDeleted('revision'),
    neverReplaced('revision', 'record_id = NEW.record_id AND rev = NEW.rev'),
    `CREATE TABLE receipt (
      record_id TEXT NOT NULL,
      rev INTEGER NOT NULL,
      payload_hash TEXT NOT NULL,
      ledger_no INTEGER NOT NULL,
      ledger_epoch INTEGER NOT NULL,
      server_time TEXT NOT NULL,
      key_id TEXT NOT NULL,
      signature TEXT NOT NULL,
      answer TEXT NOT NULL,
      stored_at TEXT NOT NULL,
      PRIMARY KEY (record_id, ledger_epoch, ledger_no)
    ) STRICT`,
    neverUpdated('receipt'),
    neverDeleted('receipt'),
    neverReplaced(
      'receipt',
      `record_id = NEW.record_id AND ledger_epoch = NEW.ledger_epoch
       AND ledger_no = NEW.ledger_no`,
    ),
    'CREATE TABLE phone_status (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT',
  ],
};
