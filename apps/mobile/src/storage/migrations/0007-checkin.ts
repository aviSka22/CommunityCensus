import type { Step } from './runner';

/**
 * What the check-in needs (S17): what the phone has to tell the server until the server says that it
 * has it, and from which entry of the ledger the server's later word on a household comes.
 *
 * And what the trim needs, the one step that ever takes bytes of a saved household away. The
 * database still refuses every other one: a revision goes only while the household has a permit, is
 * Secured, the server has its newest revision and no change of it is open, and the server's clock
 * has come to its trim time. `services/sync/trim.ts` alone writes a permit, and takes it back in the
 * same transaction. Both times are the server's, written in one form and length, so the later one
 * is the greater text. The clock of the phone has no say.
 */
export const checkin: Step = {
  to: 7,
  statements: [
    `CREATE TABLE phone_event_out (
      event_id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      detail TEXT NOT NULL,
      made_at TEXT NOT NULL,
      acked_at TEXT
    ) STRICT`,
    'ALTER TABLE record ADD COLUMN server_status_reason TEXT',
    'ALTER TABLE record ADD COLUMN server_status_ledger_no INTEGER',
    'ALTER TABLE record ADD COLUMN resend_rev INTEGER',
    // While a file was only lent, the server may have lost what it had: that revision goes again.
    "UPDATE record SET resend_rev = received_rev WHERE state = 'saved'",
    'ALTER TABLE record ADD COLUMN trimmed_at TEXT',
    'CREATE TABLE trim_permit (record_id TEXT PRIMARY KEY) STRICT',
    'DROP TRIGGER revision_never_deleted',
    `CREATE TRIGGER revision_only_trimmed BEFORE DELETE ON revision
     WHEN NOT EXISTS (
       SELECT 1 FROM record JOIN trim_permit ON trim_permit.record_id = record.id
       WHERE record.id = OLD.record_id AND record.state = 'secured'
         AND record.received_rev = record.latest_rev AND record.change_not_sent = 0
         AND NOT EXISTS (SELECT 1 FROM draft WHERE draft.record_id = record.id)
         AND record.trim_at <= (SELECT value FROM phone_status WHERE key = 'server_time')
     )
     BEGIN SELECT RAISE(ABORT, 'never deleted'); END`,
  ],
};
