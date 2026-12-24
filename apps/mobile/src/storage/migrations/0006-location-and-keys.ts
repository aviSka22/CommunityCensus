import type { Step } from './runner';

/**
 * Whether phones look for their location and what was found for an unfinished household, and what
 * the phone needs to see that a family stands on it already. `household_key` only repeats what
 * the drafts and the records say, so the database refuses no change of it.
 *
 * An app before this one kept no rule, and its marker may be past one. So the server is asked
 * for everything once more.
 */
export const locationAndKeys: Step = {
  to: 6,
  statements: [
    'ALTER TABLE draft ADD COLUMN location TEXT',
    'ALTER TABLE draft ADD COLUMN online_check TEXT',
    `CREATE TABLE location_rule (
      area_id TEXT NOT NULL PRIMARY KEY,
      rule TEXT NOT NULL,
      change_seq INTEGER NOT NULL
    ) STRICT`,
    'UPDATE form_state SET marker = 0',
    `CREATE TABLE household_key (
      record_id TEXT NOT NULL PRIMARY KEY,
      kind TEXT NOT NULL CHECK (kind IN ('draft', 'record')),
      mobile TEXT,
      head_key TEXT,
      village_id TEXT,
      head_name TEXT,
      saved_at TEXT NOT NULL
    ) STRICT`,
    'CREATE INDEX household_key_by_mobile ON household_key (mobile)',
    'CREATE INDEX household_key_by_head ON household_key (head_key)',
  ],
};
