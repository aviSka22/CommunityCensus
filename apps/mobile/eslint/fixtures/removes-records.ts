// Allowed in the one file that removes a draft, and nowhere else.
export const removesDraft = 'DELETE FROM draft WHERE record_id = ?';
// Allowed in the one file that makes the moves, and nowhere else.
export const writesState = (columns: string) => [
  "UPDATE record SET state = 'saved' WHERE id = ?",
  'UPDATE record SET trim_at = (SELECT 1 WHERE 1), state = ? WHERE id = ?',
  'update or ignore record set trim_at = ?, state=? where id = ?',
  'UPDATE record SET (trim_at, state) = (?, ?)',
  `UPDATE record SET ${columns} WHERE id = ?`,
  `UPDATE record SET trim_at = ?, ${columns} WHERE id = ?`,
  "INSERT INTO record (id, state) VALUES (?, 'received')",
  "UPDATE record AS one SET state = 'received' WHERE one.id = ?",
  `UPDATE "record" SET "state" = 'received' WHERE id = ?`,
  "UPDATE main.record SET trim_at = ?, state = 'received'",
];
// These four are allowed, every one after them is not.
export const allowed = (columns: string) => [
  "UPDATE record SET trim_at = ?, server_status = ? WHERE id = ? AND state = 'secured'",
  'INSERT INTO phone_status VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
  `CREATE TRIGGER t BEFORE UPDATE ${columns} ON revision BEGIN SELECT RAISE(ABORT, 'no'); END`,
  'Drop the pin on the house',
];
export const refused = (table: string) => [
  'DELETE FROM revision',
  'delete from record where id = ?',
  `DELETE FROM ${table}`,
  'DELETE FROM draft; DELETE FROM receipt',
  'UPDATE revision SET bytes = ?',
  'UPDATE OR IGNORE receipt SET answer = ?',
  'UPDATE main.revision SET bytes = ?',
  'UPDATE "receipt" SET answer = ?',
  `UPDATE ${table} SET bytes = 1`,
  'INSERT OR REPLACE INTO record VALUES (?)',
  'REPLACE INTO revision VALUES (?)',
  "UPDATE OR REPLACE record SET id = 'other'",
  'DROP TRIGGER revision_never_deleted',
  `ALTER TABLE ${table} DROP COLUMN bytes`,
];
