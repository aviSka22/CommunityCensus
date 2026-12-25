/** @jest-environment node */
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import path from 'node:path';

import * as ofMembers from '../src/config/build-constants';
import * as ofTests from '../src/config/build-constants.test-build';

const APP_ROOT = path.resolve(__dirname, '..');

/** What Metro goes by in a build of this variant, by its real configuration. */
function resolverOf(variant: string) {
  const said = execFileSync(
    process.execPath,
    [
      '-e',
      `const { blockList, sourceExts } = require('./metro.config.js').resolver;
       const blocked = [blockList ?? []].flat().map(({ source, flags }) => [source, flags]);
       console.log(JSON.stringify({ blocked, sourceExts }))`,
    ],
    { cwd: APP_ROOT, env: { ...process.env, APP_VARIANT: variant }, encoding: 'utf8' },
  );
  return JSON.parse(said) as { blocked: [string, string][]; sourceExts: string[] };
}

/** The files that Metro may put in a build of this variant. */
function filesIn(variant: string, folder: string): string[] {
  const patterns = resolverOf(variant).blocked.map(([source, flags]) => new RegExp(source, flags));
  return readdirSync(path.join(APP_ROOT, folder), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name))
    .filter((file) => !patterns.some((pattern) => pattern.test(file)))
    .map((file) => path.relative(APP_ROOT, file))
    .sort();
}

const TEST_ONLY =
  /^(app\/\(dev\)|src\/dev\/(fill|form-preview|gallery|capture|self-check|step-up)|src\/design-system\/probe)\/|\.test-build\.ts$/;
/** The constants that a build of this variant carries: the first ending with which there is a file. */
function constantsIn(variant: string): string | undefined {
  const files = filesIn(variant, 'src/config');
  return resolverOf(variant)
    .sourceExts.map((ending) => `src/config/build-constants.${ending}`)
    .find((file) => files.includes(file));
}

describe('the production variant', () => {
  it('has no gallery route and no capture route', () => {
    expect(filesIn('production', 'app')).toEqual([
      'app/(app)/(locked)/_layout.tsx',
      'app/(app)/(locked)/record/[id].tsx',
      'app/(app)/(tabs)/_layout.tsx',
      'app/(app)/(tabs)/announcements.tsx',
      'app/(app)/(tabs)/entries.tsx',
      'app/(app)/(tabs)/index.tsx',
      'app/(app)/_layout.tsx',
      'app/(app)/household.tsx',
      'app/(app)/settings/app-lock.tsx',
      'app/(app)/settings/index.tsx',
      'app/(app)/settings/language.tsx',
      'app/(app)/settings/pin.tsx',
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

  it('takes no marker for a copy that is not there, as a build for tests does', () => {
    expect(constantsIn('production')).toBe('src/config/build-constants.ts');
    expect(ofMembers.ACCEPT_STANDIN_MARKER).toBe(false);
    for (const variant of ['development', 'preview']) {
      expect(constantsIn(variant)).toBe('src/config/build-constants.test-build.ts');
    }
    expect(ofTests.ACCEPT_STANDIN_MARKER).toBe(true);
    // Whatever one of them says, the other says it too.
    expect(Object.keys(ofTests)).toEqual(Object.keys(ofMembers));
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
      'app/(dev)/step-up-probe.tsx',
    ]);
    expect(filesIn(variant, 'src').some((file) => file.includes('design-system/probe'))).toBe(true);
  });
});
