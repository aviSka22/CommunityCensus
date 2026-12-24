// These two are allowed in the one file that removes a draft, and nowhere else.
export const removesDraft = 'DELETE FROM draft WHERE record_id = ?';
export const removesDraftsToo = 'delete from draft';
// Allowed in the one file that changes the list of places, and nowhere else.
export const changesPlaces = [
  'DELETE FROM place_word WHERE place_row = ?',
  'DELETE FROM alias_staging',
  'INSERT OR REPLACE INTO place_alias VALUES (?)',
];
// Allowed in the one file that keeps what households are compared by, and nowhere else.
export const removesKey = 'DELETE FROM household_key WHERE record_id = ?';
// Allowed in the one file that keeps what the server says of the location, and nowhere else.
export const removesRules = 'DELETE FROM location_rule';
// Allowed in the one file that says what the server has of them, and nowhere else.
export const removesEvent = 'DELETE FROM phone_event_out WHERE acked_at < ?';
// Allowed in the one file that trims, and nowhere else.
export const permits = [
  'INSERT INTO trim_permit (record_id) VALUES (?)',
  'insert or ignore into trim_permit select id from record',
  'UPDATE trim_permit SET record_id = ?',
  'UPDATE OR IGNORE trim_permit SET record_id = ?',
  'INSERT INTO main.trim_permit VALUES (?)',
  'UPDATE "trim_permit" SET record_id = ?',
  'DELETE FROM trim_permit WHERE record_id = ?',
];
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
  'DELETE FROM revision_of_another',
  'DELETE FROM "revision"',
  'DELETE FROM place WHERE id = ?',
  'UPDATE revision SET bytes = ?',
  'UPDATE OR IGNORE receipt SET answer = ?',
  'UPDATE main.revision SET bytes = ?',
  'UPDATE "receipt" SET answer = ?',
  `UPDATE ${table} SET bytes = 1`,
  'INSERT OR REPLACE INTO record VALUES (?)',
  'REPLACE INTO revision VALUES (?)',
  "UPDATE OR REPLACE record SET id = 'other'",
  'DROP TRIGGER revision_never_deleted',
  'DROP TRIGGER revision_only_trimmed',
  `ALTER TABLE ${table} DROP COLUMN bytes`,
];
