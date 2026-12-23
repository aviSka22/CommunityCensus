/** @jest-environment node */
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

import published from '../../../data/reference/receipt/test-public-keys.json';
import { findUpdateSettings } from './checks/update-client';
import {
  IDENTITY,
  readApiBaseUrl,
  readBuildNumber,
  readHasCipher,
  readVariant,
  STORE_URL,
  VARIANTS,
  type Variant,
} from './identity';
import { networkRules } from '../plugins/with-network-trust';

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
  extra: {
    apiBaseUrl: string;
    storeUrl: string;
    receiptKeys: unknown;
    testPage?: string;
    router: Record<string, unknown>;
  };
  _internal: {
    modResults: {
      android: {
        gradleProperties: GradleProperty[];
        manifest: {
          manifest: {
            'uses-permission': { $: Record<string, string> }[];
            application: {
              $: Record<string, string>;
              activity: { $: Record<string, string> }[];
              service?: { $: Record<string, string> }[];
            }[];
          };
        };
      };
      ios: { infoPlist: Record<string, unknown>; podfileProperties: Record<string, string> };
    };
  };
}

/** Asks Expo itself for the configuration and the native files it would generate. */
async function resolve(
  variant: Variant,
  more: Record<string, string> = {},
): Promise<ResolvedConfig> {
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
        ...more,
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

/** What expo-location declares, whichever version of it is installed. */
function servicesOfTheLibrary(): string[] {
  const library = path.join(APP_ROOT, 'node_modules/expo-location/android');
  const manifest = readFileSync(path.join(library, 'src/main/AndroidManifest.xml'), 'utf8');
  return [...manifest.matchAll(/<service\s+android:name="(\.[\w.]+)"/g)].map(
    ([, name]) => `expo.modules.location${name}`,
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
    // What the two files say is checked on what was built: tools/checks/backup-exclusion.
    expect(application).toMatchObject({
      'android:allowBackup': 'false',
      'android:fullBackupContent': '@xml/no_backup',
      'android:dataExtractionRules': '@xml/no_extraction',
    });
    expect(application?.['android:usesCleartextTraffic']).toBe('false');
    expect(ios.infoPlist['NSAppTransportSecurity']).toMatchObject({
      NSAllowsArbitraryLoads: false,
    });
  });

  it.each(VARIANTS)('%s: no update address, channel or certificate (PA-46)', (variant) => {
    expect(findUpdateSettings(resolved[variant])).toEqual([]);
  });

  it.each(VARIANTS)('%s: asks for no sound or contact writing', (variant) => {
    const { android, ios } = resolved[variant]._internal.modResults;
    const asked = android.manifest.manifest['uses-permission']
      .filter((permission) => permission.$['tools:node'] !== 'remove')
      .map((permission) => permission.$['android:name']);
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

  it.each(VARIANTS)('%s: reads the location only while the app is in front (S15)', (variant) => {
    const { android, ios } = resolved[variant]._internal.modResults;
    // What the libraries add to these is checked on what was built: tools/checks/location-use.
    const { application, 'uses-permission': all } = android.manifest.manifest;
    const named = all.map(({ $ }) => [$['android:name'], $['tools:node'] ?? 'asked']);
    const about = named.filter(([name]) => name?.includes('LOCATION'));
    expect(Object.fromEntries(about)).toEqual({
      'android.permission.ACCESS_COARSE_LOCATION': 'asked',
      'android.permission.ACCESS_FINE_LOCATION': 'asked',
      'android.permission.ACCESS_BACKGROUND_LOCATION': 'remove',
    });
    const services = application.flatMap(({ service = [] }) => service).map(({ $ }) => $);
    const types = services.map((service) => service['android:foregroundServiceType'] ?? '');
    expect(types.filter((type) => type.includes('location'))).toEqual([]);
    // The library brings two that would go on reading it behind another app.
    const gone = services.filter((service) => service['tools:node'] === 'remove');
    expect(gone.map((service) => service['android:name'])).toEqual(servicesOfTheLibrary());
    expect(ios.infoPlist['UIBackgroundModes'] ?? []).not.toContain('location');
    expect(Object.keys(ios.infoPlist).filter((key) => key.startsWith('NSLocation'))).toEqual([
      'NSLocationWhenInUseUsageDescription',
    ]);
  });

  it.each(VARIANTS)('%s: the router adds no page of its own', (variant) => {
    expect(resolved[variant].extra.router).toMatchObject({ sitemap: false });
  });

  it('name the page with their own checks, but the real app has none', () => {
    expect(resolved.development.extra.testPage).toBe('/self-check');
    expect(resolved.preview.extra.testPage).toBe('/self-check');
    expect(resolved.production.extra).not.toHaveProperty('testPage');
  });

  it('keep the developer launcher text and local network out of test and real builds', () => {
    for (const variant of ['preview', 'production'] as const) {
      const { infoPlist } = resolved[variant]._internal.modResults.ios;
      expect(infoPlist).not.toHaveProperty('NSLocalNetworkUsageDescription');
      expect(infoPlist['NSAppTransportSecurity']).toMatchObject({ NSAllowsLocalNetworking: false });
    }
  });
});

describe('the cipher', () => {
  it('is left out only of a preview build that is made to be refused', async () => {
    expect(VARIANTS.map((variant) => readHasCipher(variant, undefined))).toEqual([
      true,
      true,
      true,
    ]);
    for (const variant of ['development', 'production'] as const) {
      expect(() => readHasCipher(variant, 'yes')).toThrow('preview variant only');
    }
    expect(() => readHasCipher('preview', 'no')).toThrow('preview variant only');
    const without = await resolve('preview', { WITHOUT_CIPHER: 'yes' });
    expect(gradle(without)['expo.sqlite.useSQLCipher']).toBe('false');
  }, 60_000);
});

describe('what a build may talk to', () => {
  it('is its own server, over https', () => {
    for (const variant of VARIANTS) {
      expect(readApiBaseUrl(variant, undefined)).toBe(IDENTITY[variant].apiBaseUrl);
      expect(IDENTITY[variant].apiBaseUrl).toMatch(/^https:/);
      expect(resolved[variant].extra.apiBaseUrl).toBe(IDENTITY[variant].apiBaseUrl);
    }
  });

  it('says where a newer app is found, until the server has said it', () => {
    expect(STORE_URL).toMatch(/^https:/);
    for (const variant of VARIANTS) expect(resolved[variant].extra.storeUrl).toBe(STORE_URL);
  });

  it('is another server in a test build only, and never the real app', () => {
    const another = 'https://localhost:55444';
    expect(readApiBaseUrl('development', another)).toBe(another);
    expect(readApiBaseUrl('preview', another)).toBe(another);
    expect(() => readApiBaseUrl('production', another)).toThrow('test builds only');
  });

  it('is in clear text only from a development build to the machine it runs on', () => {
    for (const plain of ['http://10.0.2.2:8000', 'http://localhost:8000']) {
      expect(readApiBaseUrl('development', plain)).toBe(plain);
      expect(() => readApiBaseUrl('preview', plain)).toThrow('https');
    }
    for (const wrong of [
      'http://192.0.2.1:8000',
      'http://10.0.2.20',
      'http://localhost.example.org',
      'https://api.example.org/v1',
      'ftp://localhost',
    ]) {
      expect(() => readApiBaseUrl('development', wrong)).toThrow('https');
    }
  });

  it('is written for Android: the emulator host, the test authority, and nothing in production', () => {
    const rulesOf = (variant: Variant) =>
      resolved[variant]._internal.modResults.android.manifest.manifest.application[0]?.$[
        'android:networkSecurityConfig'
      ];
    expect(rulesOf('development')).toBe('@xml/network_trust');
    expect(rulesOf('preview')).toBeUndefined();
    expect(rulesOf('production')).toBeUndefined();

    const development = networkRules({ variant: 'development', testAuthority: undefined });
    // Android's own checker refuses a release build whose addresses do not say this.
    expect(development?.match(/<domain [^<]+/g)).toEqual([
      '<domain includeSubdomains="false">10.0.2.2',
      '<domain includeSubdomains="false">localhost',
    ]);
    const preview = networkRules({ variant: 'preview', testAuthority: 'authority.pem' });
    expect(preview).toContain('cleartextTrafficPermitted="false"');
    expect(preview?.match(/src="[^"]+"/g)).toEqual(['src="system"', 'src="@raw/test_authority"']);
    for (const variant of ['development', 'production'] as const) {
      expect(() => networkRules({ variant, testAuthority: 'authority.pem' })).toThrow('preview');
    }
  });
});

describe('whose receipts a build believes (S09)', () => {
  const [key] = published.map(({ key_id, public_key }) => ({ key_id, public_key }));

  it("is in the build: nobody's unless it is told, and those that a test build is told", async () => {
    for (const variant of VARIANTS) expect(resolved[variant].extra.receiptKeys).toEqual([]);
    const told = await resolve('preview', { RECEIPT_PUBLIC_KEYS: JSON.stringify([key]) });
    expect(told.extra.receiptKeys).toEqual([key]);
  }, 60_000);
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
