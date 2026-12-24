/** @jest-environment node */
import { currentName } from '../member-files';
import { nodeStorage } from '../node';
import { mustBeOpen, PhoneFolder } from '../node/phone';
import { StorageError, type Connection } from '../ports';

const INTO_DRAFT =
  'INTO draft (record_id, base_rev, form_version, step, answers, created_at, updated_at)';

/** A file with a saved household and a draft in it, opened with nothing of the app between. */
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
  await raw.run(`INSERT ${INTO_DRAFT} VALUES ('d', 0, 1, 'place', '{"answers":{}}', 't', 't')`);
  await raw.run("INSERT INTO declined_tally VALUES ('v', 2, 'day')");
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
    [
      'a household that is neither unfinished nor saved',
      "INSERT INTO household_key (record_id, kind, saved_at) VALUES ('r', 'other', 't')",
    ],
    // The answers of a draft change, and nothing else about it does.
    [
      'a draft to be replaced',
      `REPLACE ${INTO_DRAFT} VALUES ('d', 0, 1, 'meeting', '{}', 't', 't')`,
    ],
    ['a draft to become that of another household', "UPDATE draft SET record_id = 'r'"],
    ['a draft to go over to another version of the form', 'UPDATE draft SET form_version = 2'],
    ['a draft to be the change of a saved revision', 'UPDATE draft SET base_rev = 1'],
    ['a draft to have been begun at another time', "UPDATE draft SET created_at = 'u'"],
    ['the count of who declined to be removed', 'DELETE FROM declined_tally'],
    ['that count to go down', "UPDATE declined_tally SET count = 1, changed_at = 'u'"],
    ['that count to say another day and be the same', "UPDATE declined_tally SET changed_at = 'u'"],
    [
      'that count to go to another village',
      "UPDATE declined_tally SET village_id = 'w', count = 3",
    ],
    ['that count to be replaced', "REPLACE INTO declined_tally VALUES ('v', 0, 'day')"],
    ['a count below none', "INSERT INTO declined_tally VALUES ('w', -1, 'day')"],
    ['a count for no village', "INSERT INTO declined_tally VALUES ('', 1, 'day')"],
  ])('%s', async (_what, statement) => {
    const raw = await rawFile();
    const everything = async () => [
      await raw.all('SELECT * FROM record'),
      await raw.all('SELECT record_id, rev, hex(bytes), hash FROM revision'),
      await raw.all('SELECT * FROM receipt'),
      await raw.all('SELECT * FROM form_definition'),
      await raw.all('SELECT * FROM form_state'),
      await raw.all('SELECT * FROM draft'),
      await raw.all('SELECT * FROM declined_tally'),
    ];
    const before = await everything();
    const error = await raw.run(statement).catch((one: unknown) => one);
    expect(error).toBeInstanceOf(StorageError);
    expect(((error as StorageError).code ?? 0) & 0xff).toBe(CONSTRAINT);
    expect(await everything()).toEqual(before);
  });
});
