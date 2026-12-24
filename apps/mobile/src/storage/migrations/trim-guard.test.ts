/** @jest-environment node */
import type { Database } from '../database';
import { mustBeOpen, PhoneFolder } from '../node/phone';
import { StorageError } from '../ports';
import { ANNA, putRecord } from '../testing';

const CONSTRAINT = 19;
const DUE = '2027-03-15T06:12:49.120000Z';

/** Two households. The first may be trimmed: every test takes one thing away from that. */
async function mayTrimOne(): Promise<Database> {
  const { members } = await new PhoneFolder().start();
  const { database } = mustBeOpen(await members.open(ANNA));
  for (const id of ['one', 'two']) await putRecord(database, id);
  await database.write(async ({ run }) => {
    await run("INSERT INTO receipt VALUES ('one', 1, 'h', 7, 1, 't', 'k', 's', 'received', 't')");
    await run("UPDATE record SET state = 'secured', received_rev = 1, trim_at = ?", DUE);
    await run("INSERT INTO phone_status VALUES ('server_time', ?)", DUE);
    await run("INSERT INTO trim_permit VALUES ('one')");
  });
  return database;
}
const run = (database: Database, statement: string) =>
  database.write((transaction) => transaction.run(statement));
const everythingIn = async (database: Database) => [
  await database.all('SELECT * FROM record ORDER BY id'),
  await database.all('SELECT record_id, rev, hex(bytes), hash FROM revision ORDER BY record_id'),
  await database.all('SELECT * FROM receipt'),
];

async function mustRefuse(database: Database, statement: string): Promise<void> {
  const before = await everythingIn(database);
  const error = await run(database, statement).catch((one: unknown) => one);
  expect(error).toBeInstanceOf(StorageError);
  expect(((error as StorageError).code ?? 0) & 0xff).toBe(CONSTRAINT);
  expect(await everythingIn(database)).toEqual(before);
}
const REMOVE_ONE = "DELETE FROM revision WHERE record_id = 'one'";

describe('trim-guard: the bytes of a saved household', () => {
  it('go with its permit, once it is Secured and its time has come, and those of no other', async () => {
    const database = await mayTrimOne();
    await mustRefuse(database, "DELETE FROM revision WHERE record_id = 'two'");
    await mustRefuse(database, 'DELETE FROM revision');
    await run(database, REMOVE_ONE);
    expect(await database.all('SELECT record_id FROM revision')).toEqual([{ record_id: 'two' }]);
  });

  it.each([
    ['there is no permit', 'DELETE FROM trim_permit'],
    ['the permit is for another household', "UPDATE trim_permit SET record_id = 'two'"],
    ['it is not sent', "UPDATE record SET state = 'saved'"],
    ['it is only received', "UPDATE record SET state = 'received'"],
    ['it is held', "UPDATE record SET state = 'held'"],
    ['it was trimmed before', "UPDATE record SET state = 'trimmed'"],
    ['only another one is Secured', "UPDATE record SET state = 'received' WHERE id = 'one'"],
    ['it has no trim time', 'UPDATE record SET trim_at = NULL'],
    [
      'its trim time comes in a millionth of a second',
      "UPDATE record SET trim_at = '2027-03-15T06:12:49.120001Z'",
    ],
    ['the server was last heard before it', "UPDATE phone_status SET value = '2027-03-15T06:12'"],
    ['the server was never heard', "UPDATE phone_status SET key = 'last_contact_at'"],
    ['the server has only an earlier revision', 'UPDATE record SET latest_rev = 2'],
    ['a change of it was not sent', 'UPDATE record SET change_not_sent = 1'],
    [
      'a change of it is open',
      `INSERT INTO draft (record_id, base_rev, form_version, step, answers, created_at, updated_at)
       VALUES ('one', 1, 1, 'review', '{}', 't', 't')`,
    ],
  ])('stay where %s', async (_what, change) => {
    const database = await mayTrimOne();
    await run(database, change);
    await mustRefuse(database, REMOVE_ONE);
  });

  it.each([
    ['changed', "UPDATE revision SET bytes = x'7b207d'"],
    ['replaced', "REPLACE INTO revision VALUES ('one', 1, x'00', 'h', 1, 't')"],
  ])('are never %s, with a permit neither', async (_what, statement) => {
    await mustRefuse(await mayTrimOne(), statement);
  });

  it('are all that a permit lets go: the household and its receipt stay', async () => {
    const database = await mayTrimOne();
    await mustRefuse(database, 'DELETE FROM record');
    await mustRefuse(database, 'DELETE FROM receipt');
  });
});
