import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const FOLDER = path.join(__dirname, '../../../../../../data/reference/forms');

/** Only Metro finds files while it builds. A test reads the same folder. */
export const formFiles: Readonly<Record<string, unknown>> = Object.fromEntries(
  readdirSync(FOLDER)
    .filter((file) => /^form-v\d+\.json$/.test(file))
    .map((file) => [
      path.basename(file, '.json'),
      JSON.parse(readFileSync(path.join(FOLDER, file), 'utf8')) as unknown,
    ]),
);
