/** @jest-environment node */
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import path from 'node:path';

const APP_ROOT = path.resolve(__dirname, '..');

/** The files that Metro may put in a build of this variant, by its real configuration. */
function filesIn(variant: string, folder: string): string[] {
  const blocked = JSON.parse(
    execFileSync(
      process.execPath,
      [
        '-e',
        `const { blockList } = require('./metro.config.js').resolver;
         console.log(JSON.stringify([blockList ?? []].flat().map(({ source, flags }) => [source, flags])))`,
      ],
      { cwd: APP_ROOT, env: { ...process.env, APP_VARIANT: variant }, encoding: 'utf8' },
    ),
  ) as [string, string][];
  const patterns = blocked.map(([source, flags]) => new RegExp(source, flags));
  return readdirSync(path.join(APP_ROOT, folder), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name))
    .filter((file) => !patterns.some((pattern) => pattern.test(file)))
    .map((file) => path.relative(APP_ROOT, file))
    .sort();
}

const TEST_ONLY =
  /^(app\/\(dev\)|src\/dev\/(fill|form-preview|gallery|capture|self-check)|src\/design-system\/probe)\//;

describe('the production variant', () => {
  it('has no gallery route and no capture route', () => {
    expect(filesIn('production', 'app')).toEqual([
      'app/(app)/(tabs)/_layout.tsx',
      'app/(app)/(tabs)/announcements.tsx',
      'app/(app)/(tabs)/entries.tsx',
      'app/(app)/(tabs)/index.tsx',
      'app/(app)/_layout.tsx',
      'app/(app)/household.tsx',
      'app/(app)/settings/index.tsx',
      'app/(app)/settings/language.tsx',
      'app/(app)/settings/theme-text-size.tsx',
      'app/(app)/sync-details.tsx',
      'app/(app)/update.tsx',
      'app/(entry)/_layout.tsx',
      'app/(entry)/mobile.tsx',
      'app/(entry)/not-invited.tsx',
      'app/(entry)/otp.tsx',
      'app/(entry)/welcome.tsx',
      'app/+not-found.tsx',
      'app/_layout.tsx',
    ]);
    expect(filesIn('production', 'src').filter((file) => TEST_ONLY.test(file))).toEqual([]);
  });

  it.each(['development', 'preview'])('and %s has them', (variant) => {
    const routes = filesIn(variant, 'app').filter((file) => TEST_ONLY.test(file));
    expect(routes).toEqual([
      'app/(dev)/_layout.tsx',
      'app/(dev)/capture.tsx',
      'app/(dev)/fill.tsx',
      'app/(dev)/form-preview.tsx',
      'app/(dev)/gallery/[page].tsx',
      'app/(dev)/gallery/index.tsx',
      'app/(dev)/reopen.tsx',
      'app/(dev)/self-check.tsx',
      'app/(dev)/server.tsx',
    ]);
    expect(filesIn(variant, 'src').some((file) => file.includes('design-system/probe'))).toBe(true);
  });
});
