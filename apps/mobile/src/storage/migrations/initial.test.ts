/** @jest-environment node */
import { currentName } from '../member-files';
import { nodeStorage } from '../node';
import { mustBeOpen, PhoneFolder } from '../node/phone';
import { StorageError, type Connection } from '../ports';

/** A file with one saved household in it, opened with nothing of the app between. */
async function rawFile(): Promise<Connection> {
  const phone = new PhoneFolder();
  const { members } = await phone.start();
  await mustBeOpen(await members.open('anna')).database.close();
  const raw = await nodeStorage(phone.folder).open(currentName('anna'));
  await raw.run(`PRAGMA key = "x'${phone.keys.get('dbkey.anna')}'"`);
  await raw.run(
    `INSERT INTO record (id, reference, state, latest_rev, form_version, village_id, first_saved_at, last_saved_at)
     VALUES ('r', 'K7FM-0001', 'saved', 1, 1, 'v', 't', 't')`,
  );
  await raw.run("INSERT INTO revision VALUES ('r', 1, x'7b7d', 'h', 1, 't')");
  await raw.run("INSERT INTO receipt VALUES ('r', 1, 'h', 7, 1, 't', 'k', 's', 'received', 't')");
  await raw.run("INSERT INTO form_definition VALUES (1, 'published', NULL, '{}', 'h', 0, NULL)");
  return raw;
}
const CONSTRAINT = 19;

describe('the database itself refuses', () => {
  it.each([
    ['a change to a revision', "UPDATE revision SET bytes = x'7b207d'"],
    ['a revision to be removed', 'DELETE FROM revision'],
    ['a change to a receipt', 'UPDATE receipt SET ledger_no = 8'],
    ['a receipt to be removed', 'DELETE FROM receipt'],
    ['a record to be removed', 'DELETE FROM record'],
    // An insert can remove a row too.
    ['a revision to be replaced', "REPLACE INTO revision VALUES ('r', 1, x'00', 'h', 1, 't')"],
    [
      'a receipt to be replaced',
      "REPLACE INTO receipt VALUES ('r', 1, 'h', 7, 1, 't', 'k', 'x', 'received', 't')",
    ],
    [
      'a record to be replaced by its ID',
      `REPLACE INTO record (id, reference, state, latest_rev, form_version, village_id, first_saved_at, last_saved_at)
       VALUES ('r', 'K7FM-0002', 'saved', 1, 1, 'v', 't', 't')`,
    ],
    [
      'a record to be replaced by its reference',
      `REPLACE INTO record (id, reference, state, latest_rev, form_version, village_id, first_saved_at, last_saved_at)
       VALUES ('other', 'K7FM-0001', 'saved', 1, 1, 'v', 't', 't')`,
    ],
    ['a record to get another ID', "UPDATE OR REPLACE record SET id = 'other'"],
    ['a record to get another reference', "UPDATE OR REPLACE record SET reference = 'K7FM-0009'"],
    ['a state that there is not', "UPDATE record SET state = 'sending'"],
    ['a version of the form to be removed', 'DELETE FROM form_definition'],
    ['a second row of what was fetched', 'INSERT INTO form_state VALUES (2, 0, 0)'],
    ['a test group that is neither yes nor no', 'UPDATE form_state SET test_group = 2'],
  ])('%s', async (_what, statement) => {
    const raw = await rawFile();
    const everything = async () => [
      await raw.all('SELECT * FROM record'),
      await raw.all('SELECT record_id, rev, hex(bytes), hash FROM revision'),
      await raw.all('SELECT * FROM receipt'),
      await raw.all('SELECT * FROM form_definition'),
      await raw.all('SELECT * FROM form_state'),
    ];
    const before = await everything();
    const error = await raw.run(statement).catch((one: unknown) => one);
    expect(error).toBeInstanceOf(StorageError);
    expect(((error as StorageError).code ?? 0) & 0xff).toBe(CONSTRAINT);
    expect(await everything()).toEqual(before);
  });
});
