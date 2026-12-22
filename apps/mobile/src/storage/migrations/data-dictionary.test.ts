/** @jest-environment node */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { currentName } from '../member-files';
import { nodeStorage } from '../node';
import { mustBeOpen, PhoneFolder } from '../node/phone';
import { STRUCTURE_VERSION } from './steps';

const DOCUMENT = readFileSync(join(__dirname, '../../../../../docs/data-dictionary.md'), 'utf8');

/** Each table of the part "Phone database": its columns, their type, and whether one may be empty. */
function described(): Record<string, string[]> {
  const [, part = ''] = DOCUMENT.split('\n## Phone database\n');
  const tables = part.split('\n### Phone: ').slice(1);
  return Object.fromEntries(
    tables.map((table) => [
      /^`(\w+)`/.exec(table)?.[1] ?? '',
      Array.from(table.matchAll(/^\| `(\w+)` \| (\w+) \| (yes|no) \|/gm), ([, ...says]) =>
        says.join(' '),
      ),
    ]),
  );
}

async function built(): Promise<Record<string, string[]>> {
  const phone = new PhoneFolder();
  const { members } = await phone.start();
  await mustBeOpen(await members.open('anna')).database.close();
  const raw = await nodeStorage(phone.folder).open(currentName('anna'));
  await raw.run(`PRAGMA key = "x'${phone.keys.get('dbkey.anna')}'"`);
  const rows = await raw.all<{ name: string; column: string; type: string; notnull: number }>(
    `SELECT m.name, c.name AS "column", c.type, c."notnull"
     FROM sqlite_master m, pragma_table_info(m.name) c
     WHERE m.type = 'table' ORDER BY m.name, c.cid`,
  );
  await raw.close();
  const tables: Record<string, string[]> = {};
  for (const { name, column, type, notnull } of rows) {
    (tables[name] ??= []).push(`${column} ${type.toLowerCase()} ${notnull === 1 ? 'no' : 'yes'}`);
  }
  return tables;
}

describe('the data dictionary', () => {
  it('says what the migrations of the phone make', async () => {
    expect(described()).toEqual(await built());
    expect(DOCUMENT).toContain(`at **structure version ${STRUCTURE_VERSION}** (`);
  });
});
