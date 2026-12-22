import type { Step } from './runner';

/**
 * Where an unfinished form stands, down to the question, and how many families of a village did not
 * agree to be counted: a number, and nothing about any of them.
 *
 * No trigger keeps a draft from being removed: it is the one thing that may go, and the database
 * cannot see whether this one may (`draft-erase.ts` makes sure of it). What it can refuse is
 * that a draft is written over with another one, or becomes that of another household or version.
 */
export const drafts: Step = {
  to: 4,
  statements: [
    'ALTER TABLE draft ADD COLUMN position TEXT',
    `CREATE TRIGGER draft_never_replaced BEFORE INSERT ON draft
     WHEN EXISTS (SELECT 1 FROM draft WHERE record_id = NEW.record_id)
     BEGIN SELECT RAISE(ABORT, 'never replaced'); END`,
    `CREATE TRIGGER draft_never_another
     BEFORE UPDATE OF record_id, base_rev, form_version, created_at ON draft
     BEGIN SELECT RAISE(ABORT, 'never changed'); END`,
    `CREATE TABLE declined_tally (
      village_id TEXT PRIMARY KEY CHECK (village_id <> ''),
      count INTEGER NOT NULL CHECK (count >= 0),
      changed_at TEXT NOT NULL
    ) STRICT`,
    `CREATE TRIGGER declined_tally_never_deleted BEFORE DELETE ON declined_tally
     BEGIN SELECT RAISE(ABORT, 'never deleted'); END`,
    `CREATE TRIGGER declined_tally_never_replaced BEFORE INSERT ON declined_tally
     WHEN EXISTS (SELECT 1 FROM declined_tally WHERE village_id = NEW.village_id)
     BEGIN SELECT RAISE(ABORT, 'never replaced'); END`,
    `CREATE TRIGGER declined_tally_only_rises BEFORE UPDATE ON declined_tally
     WHEN NEW.count <= OLD.count OR NEW.village_id <> OLD.village_id
     BEGIN SELECT RAISE(ABORT, 'the count only rises'); END`,
  ],
};
