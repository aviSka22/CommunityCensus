import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const APP_ROOT = path.resolve(__dirname, '..');

export interface Complaint {
  readonly ruleId: string | null;
  readonly line: number;
  readonly message: string;
}

/** Lints a fixture with the app's real configuration, as if it stood at `asPath`. */
export function complaints(fixture: string, asPath: string): Complaint[] {
  const result = spawnSync(
    process.execPath,
    [
      path.join(APP_ROOT, 'node_modules/eslint/bin/eslint.js'),
      '--format=json',
      '--stdin',
      `--stdin-filename=${asPath}`,
      // The path does not exist on disk, so the rules that need the whole program are left out.
      '--parser-options=projectService:false',
      '--rule={"@typescript-eslint/no-floating-promises":"off","@typescript-eslint/no-misused-promises":"off","@typescript-eslint/switch-exhaustiveness-check":"off","import/no-unresolved":"off"}',
    ],
    {
      cwd: APP_ROOT,
      input: readFileSync(path.join(__dirname, 'fixtures', fixture), 'utf8'),
      encoding: 'utf8',
    },
  );
  const [report] = JSON.parse(result.stdout) as { messages: Complaint[] }[];
  return report?.messages ?? [];
}

export const rulesBroken = (fixture: string, asPath: string) =>
  complaints(fixture, asPath).map(({ ruleId }) => ruleId ?? 'parse error');
