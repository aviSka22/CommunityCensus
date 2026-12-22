/** @jest-environment node */
import { rulesBroken } from './lint-fixture';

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

describe('the network', () => {
  it('is reached through its one client', () => {
    expect(rulesBroken('calls-fetch.ts', 'src/services/drafts/example.ts')).toEqual([
      'no-restricted-globals',
      'no-restricted-globals',
    ]);
    expect(rulesBroken('calls-fetch.ts', 'src/network/example.ts')).toEqual([]);
  });
});

describe('the preferences file', () => {
  it('is refused outside the list, also inside a service', () => {
    for (const asPath of ['src/services/drafts/example.ts', 'src/design-system/theme/other.ts']) {
      expect(rulesBroken('imports-preferences.ts', asPath)).toEqual([
        '@typescript-eslint/no-restricted-imports',
      ]);
    }
  });

  it('is open to a module on the list', () => {
    expect(rulesBroken('imports-preferences.ts', 'src/i18n/index.ts')).toEqual([]);
  });
});
