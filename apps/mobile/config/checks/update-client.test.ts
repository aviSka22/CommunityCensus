/** @jest-environment node */
import lockfile from '../../package-lock.json';
import manifest from '../../package.json';
import { findUpdateClientInPackages, findUpdateSettings } from './update-client';

describe('no update client (PA-46)', () => {
  it('finds none in the dependency list or the lockfile', () => {
    expect(findUpdateClientInPackages(manifest, lockfile)).toEqual([]);
  });

  it('fails a fixture that adds one, directly or through another library', () => {
    const withClient = { dependencies: { ...manifest.dependencies, 'expo-updates': '~58.0.24' } };
    expect(findUpdateClientInPackages(withClient, lockfile)).toEqual([
      'package.json: expo-updates',
    ]);

    const lockedThroughAnother = {
      packages: {
        ...lockfile.packages,
        'node_modules/some-library/node_modules/expo-updates': { version: '58.0.24' },
      },
    };
    expect(findUpdateClientInPackages(manifest, lockedThroughAnother)).toEqual([
      'lockfile: node_modules/some-library/node_modules/expo-updates',
    ]);
  });

  it('does not mistake the interface package, which holds no client, for one', () => {
    expect(Object.keys(lockfile.packages)).toContain('node_modules/expo-updates-interface');
    expect(findUpdateClientInPackages(manifest, lockfile)).toEqual([]);
  });

  it('fails a configuration that holds an address, a channel or a certificate', () => {
    const settings = {
      updates: { url: 'https://updates.example.org' },
      runtimeVersion: '1',
      ios: { runtimeVersion: '1' },
      _internal: {
        modResults: {
          android: {
            manifest: [{ $: { 'android:name': 'expo.modules.updates.EXPO_UPDATE_URL' } }],
          },
          ios: { expoPlist: { EXUpdatesCodeSigningCertificate: 'x' } },
        },
      },
    };
    expect(findUpdateSettings(settings)).toEqual([
      'config: updates',
      'config: runtimeVersion',
      'config: ios.runtimeVersion',
      'native: expo.modules.updates.EXPO_UPDATE_URL',
      'native: EXUpdatesCodeSigningCertificate',
    ]);
  });
});
