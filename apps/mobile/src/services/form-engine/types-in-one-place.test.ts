/** @jest-environment node */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const SRC = join(__dirname, '../..');
/** Who may tell one type of question from another, and why. */
const MAY = [
  'services/form-engine/types.ts', // names them
  'services/form-engine/answer-types.ts', // knows what each makes of an answer
  'services/form-engine/definitions/bundled.ts', // the form file itself, as text
  'design-system/form/QuestionField.tsx', // draws each
  // The fixed form of S07, until S12 takes its screens away.
  'services/collection/fixed/fixed-form.ts',
  'services/collection/fixed/hard-checks.ts',
  'screens/collection/QuestionField.tsx',
];
/** A name that no other thing has, or a look at `type`: `name`, `date` and `mobile` are also words. */
const TELLS_TYPES_APART =
  /\b(single_choice|multi_choice|short_text|yes_no|birth_or_age|member_ref)\b|\btype\s*[!=]==|switch \([^)]*\btype\)/;

/** A new type then needs its row in two tables, which the type check asks for, and nothing else. */
it('no other file looks at the type of a question', () => {
  const telling = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
    .filter((file) => /(?<!\.test)\.tsx?$/.test(file))
    .filter((file) => TELLS_TYPES_APART.test(readFileSync(join(SRC, file), 'utf8')))
    .map((file) => relative(SRC, join(SRC, file)));
  expect(telling.sort()).toEqual([...MAY].sort());
});
