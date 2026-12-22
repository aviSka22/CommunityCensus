/** @jest-environment node */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const APP_ROOT = path.resolve(__dirname, '..');

/** Lints a fixture with the app's real configuration, as if it stood at `asPath`. */
function rulesBroken(fixture: string, asPath: string): string[] {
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
  const [report] = JSON.parse(result.stdout) as { messages: { ruleId: string | null }[] }[];
  return (report?.messages ?? []).map((message) => message.ruleId ?? 'parse error');
}

describe('import rules', () => {
  it.each(['src/services/record-store/example.ts', 'src/services/sync/engine/example.ts'])(
    'refuses React Native in %s',
    (asPath) => {
      expect(rulesBroken('headless-imports-react-native.ts', asPath)).toEqual([
        'no-restricted-imports',
      ]);
    },
  );

  it('refuses storage in a screen', () => {
    expect(rulesBroken('screen-imports-storage.ts', 'src/screens/home/Example.ts')).toEqual([
      'no-restricted-imports',
    ]);
  });

  it('accepts the same imports where they belong', () => {
    expect(rulesBroken('headless-imports-react-native.ts', 'src/screens/home/Example.ts')).toEqual(
      [],
    );
    expect(rulesBroken('screen-imports-storage.ts', 'src/services/drafts/example.ts')).toEqual([]);
  });
});
