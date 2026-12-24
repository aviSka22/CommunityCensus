/**
 * What takes the newest change of the file's structure back (S17): afterwards the file is as the app
 * before that change has made it, with every household that is in it, and the next start of the app
 * makes the change for real. It is for the flow `migration-with-200` on an emulator, where no app of
 * before is at hand, and it stands in test builds alone.
 *
 * It belongs to the newest step. Whoever adds one writes here how that one is taken back, in the
 * place of this: `structure.test.ts` compares the file with one that never had the change.
 */
export const WAY_BACK = {
  from: 7,
  statements: [
    'DROP TRIGGER revision_only_trimmed',
    `CREATE TRIGGER revision_never_deleted BEFORE DELETE ON revision
   BEGIN SELECT RAISE(ABORT, 'never deleted'); END`,
    'DROP TABLE trim_permit',
    'ALTER TABLE record DROP COLUMN trimmed_at',
    'ALTER TABLE record DROP COLUMN resend_rev',
    'ALTER TABLE record DROP COLUMN server_status_ledger_no',
    'ALTER TABLE record DROP COLUMN server_status_reason',
    'DROP TABLE phone_event_out',
  ],
};
