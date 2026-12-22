import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import Ajv2020 from 'ajv/dist/2020';

const SCHEMA = '../../../../../data/reference/record-format/format-1.schema.json';

/**
 * For the tests: whether the content of a record is what the schema of byte format 1 asks for.
 * It is not in `testing.ts`, because the process that kill.test.ts kills loads that one.
 */
export const isFormatOne = new Ajv2020().compile(
  JSON.parse(readFileSync(join(__dirname, SCHEMA), 'utf8')) as object,
);
