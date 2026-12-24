/** @jest-environment node */
import { rulesBroken } from './lint-fixture';

describe('import rules', () => {
  it.each([
    ...['record-store', 'sync/engine', 'form-engine', 'text', 'reference', 'places', 'location'],
    'duplicates',
  ])('refuses React Native in the service %s', (service) => {
    expect(
      rulesBroken('headless-imports-react-native.ts', `src/services/${service}/example.ts`),
    ).toEqual(['no-restricted-imports']);
  });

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

describe('the form for a household', () => {
  it.each(['src/screens/collection/Example.ts', 'src/services/collection/example.ts'])(
    'asks for no role and no assignment in %s',
    (asPath) => {
      expect(rulesBroken('asks-for-a-role.ts', asPath)).toEqual([
        'no-restricted-imports',
        'no-restricted-imports',
      ]);
    },
  );

  it('keeps the rule of every screen, and leaves the others their own', () => {
    expect(rulesBroken('screen-imports-storage.ts', 'src/screens/collection/Example.ts')).toEqual([
      'no-restricted-imports',
    ]);
    expect(rulesBroken('asks-for-a-role.ts', 'src/screens/team/Example.ts')).toEqual([]);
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

describe('where the phone is', () => {
  it('is asked by one module, and by none that may do more than others', () => {
    for (const asPath of ['src/screens/home/Example.ts', 'src/i18n/index.ts', 'app/example.tsx']) {
      expect(rulesBroken('asks-where-the-phone-is.ts', asPath)).toEqual([
        '@typescript-eslint/no-restricted-imports',
      ]);
    }
    const platform = 'src/services/location/platform.ts';
    expect(rulesBroken('asks-where-the-phone-is.ts', platform)).toEqual([]);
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
