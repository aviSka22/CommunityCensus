/** @jest-environment node */
import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';

import { findUpdateSettings } from './checks/update-client';
import { readBuildNumber, readVariant, VARIANTS, type Variant } from './identity';

const APP_ROOT = path.resolve(__dirname, '..');
const run = promisify(execFile);

interface GradleProperty {
  type: string;
  key?: string;
  value?: string;
}

interface ResolvedConfig extends Record<string, unknown> {
  name: string;
  sdkVersion: string;
  orientation: string;
  android: { package: string; versionCode: number };
  ios: { bundleIdentifier: string; buildNumber: string };
  _internal: {
    modResults: {
      android: {
        gradleProperties: GradleProperty[];
        manifest: {
          manifest: {
            'uses-permission': { $: Record<string, string> }[];
            application: { $: Record<string, string>; activity: { $: Record<string, string> }[] }[];
          };
        };
      };
      ios: { infoPlist: Record<string, unknown>; podfileProperties: Record<string, string> };
    };
  };
}

/** Asks Expo itself for the configuration and the native files it would generate. */
async function resolve(variant: Variant): Promise<ResolvedConfig> {
  const { stdout } = await run(
    process.execPath,
    [path.join(APP_ROOT, 'node_modules/expo/bin/cli'), 'config', '--type', 'introspect', '--json'],
    {
      cwd: APP_ROOT,
      env: {
        ...process.env,
        APP_VARIANT: variant,
        BUILD_NUMBER: '42',
        EXPO_OFFLINE: '1',
        EXPO_NO_TELEMETRY: '1',
        NODE_ENV: 'production',
      },
      maxBuffer: 32 * 1024 * 1024,
    },
  );
  return JSON.parse(stdout) as ResolvedConfig;
}

const resolved = {} as Record<Variant, ResolvedConfig>;

beforeAll(async () => {
  await Promise.all(
    VARIANTS.map(async (variant) => {
      resolved[variant] = await resolve(variant);
    }),
  );
}, 60_000);

function gradle(config: ResolvedConfig): Record<string, string | undefined> {
  const properties = config._internal.modResults.android.gradleProperties;
  return Object.fromEntries(
    properties.filter((item) => item.type === 'property').map((item) => [item.key, item.value]),
  );
}

describe('the three variants', () => {
  it('have different application IDs, so they install side by side', () => {
    expect(new Set(VARIANTS.map((variant) => resolved[variant].android.package)).size).toBe(3);
    expect(new Set(VARIANTS.map((variant) => resolved[variant].ios.bundleIdentifier)).size).toBe(3);
    expect(new Set(VARIANTS.map((variant) => resolved[variant].name)).size).toBe(3);
  });

  it.each(VARIANTS)('%s: phone floors, portrait, New Architecture, cipher', (variant) => {
    const config = resolved[variant];
    const { android, ios } = config._internal.modResults;
    expect(gradle(config)).toMatchObject({
      'android.minSdkVersion': '24',
      'android.targetSdkVersion': '36',
      'expo.sqlite.useSQLCipher': 'true',
    });
    expect(ios.podfileProperties).toMatchObject({
      'ios.deploymentTarget': '16.4',
      'expo.sqlite.useSQLCipher': 'true',
    });
    // The New Architecture has had no off switch since SDK 55; its value is in the SDK's own native
    // template, so the phone jobs check it in the generated project (.github/workflows/phone.yml).
    expect(Number.parseInt(config.sdkVersion, 10)).toBeGreaterThanOrEqual(55);
    expect(config).not.toHaveProperty('newArchEnabled');
    expect(gradle(config)['newArchEnabled']).not.toBe('false');
    expect(config.orientation).toBe('portrait');
    const activities = android.manifest.manifest.application[0]?.activity ?? [];
    expect(activities[0]?.$['android:screenOrientation']).toBe('portrait');
    expect(ios.infoPlist['UISupportedInterfaceOrientations']).toEqual([
      'UIInterfaceOrientationPortrait',
      'UIInterfaceOrientationPortraitUpsideDown',
    ]);
    expect(config.android.versionCode).toBe(42);
    expect(config.ios.buildNumber).toBe('42');
  });

  it.each(VARIANTS)('%s: phone backup off, clear-text traffic off', (variant) => {
    const { android, ios } = resolved[variant]._internal.modResults;
    const application = android.manifest.manifest.application[0]?.$;
    expect(application?.['android:allowBackup']).toBe('false');
    expect(application?.['android:usesCleartextTraffic']).toBe('false');
    expect(ios.infoPlist['NSAppTransportSecurity']).toMatchObject({
      NSAllowsArbitraryLoads: false,
    });
  });

  it.each(VARIANTS)('%s: no update address, channel or certificate (PA-46)', (variant) => {
    expect(findUpdateSettings(resolved[variant])).toEqual([]);
  });

  it.each(VARIANTS)('%s: asks for no background location, sound or contact writing', (variant) => {
    const { android, ios } = resolved[variant]._internal.modResults;
    const asked = android.manifest.manifest['uses-permission']
      .filter((permission) => permission.$['tools:node'] !== 'remove')
      .map((permission) => permission.$['android:name']);
    expect(asked).not.toContain('android.permission.ACCESS_BACKGROUND_LOCATION');
    expect(asked).not.toContain('android.permission.RECORD_AUDIO');
    expect(asked).not.toContain('android.permission.WRITE_CONTACTS');
    const purposeTexts = Object.keys(ios.infoPlist).filter((key) => /^NS.*Usage/.test(key));
    expect(purposeTexts.filter((key) => key !== 'NSLocalNetworkUsageDescription').sort()).toEqual([
      'NSCameraUsageDescription',
      'NSContactsUsageDescription',
      'NSFaceIDUsageDescription',
      'NSLocationWhenInUseUsageDescription',
      'NSPhotoLibraryUsageDescription',
    ]);
  });

  it('keep the developer launcher text and local network out of test and real builds', () => {
    for (const variant of ['preview', 'production'] as const) {
      const { infoPlist } = resolved[variant]._internal.modResults.ios;
      expect(infoPlist).not.toHaveProperty('NSLocalNetworkUsageDescription');
      expect(infoPlist['NSAppTransportSecurity']).toMatchObject({ NSAllowsLocalNetworking: false });
    }
  });
});

describe('build inputs', () => {
  it('stops on an unknown variant or a build number that is not a whole number', () => {
    expect(readVariant(undefined)).toBe('development');
    expect(() => readVariant('live')).toThrow('APP_VARIANT');
    expect(readBuildNumber('7')).toBe(7);
    for (const wrong of ['0', '-1', '1.5', 'abc', '12345678901']) {
      expect(() => readBuildNumber(wrong)).toThrow('BUILD_NUMBER');
    }
  });
});
