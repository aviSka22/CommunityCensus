import type { Step } from './runner';

/**
 * What the check-in needs (S17): what the phone has to tell the server until the server says that it
 * has it, and from which entry of the ledger the server's later word on a household comes.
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
  ],
};
