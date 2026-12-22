import type { Step } from './runner';

/**
 * How often each household was tried, and what came back last. Bookkeeping only: it holds no byte
 * of a record, and nothing in it says that the server has one.
 */
export const syncAttempt: Step = {
  to: 2,
  statements: [
    `CREATE TABLE sync_attempt (
      record_id TEXT PRIMARY KEY,
      attempts INTEGER NOT NULL,
      consecutive_failures INTEGER NOT NULL,
      last_attempt_at TEXT NOT NULL,
      next_attempt_at TEXT,
      last_answer TEXT NOT NULL
    ) STRICT`,
  ],
};
