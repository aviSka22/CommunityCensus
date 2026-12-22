// The app's own rules, for TypeScript that Node runs. `npm run lint` in apps/mobile uses this.
import app from '../../apps/mobile/eslint.config.mjs';

export default [
  ...app,
  // There is no React here to take the version from, and without one its plugin warns every time.
  { settings: { react: { version: '19.0' } } },
  {
    files: ['**/*.ts'],
    rules: {
      // The type check finds the files behind `@/`.
      'import/no-unresolved': 'off',
      // These are settings of this machine. No build puts them into an app.
      'expo/no-dynamic-env-var': 'off',
      // Node waits for its tests by itself.
      '@typescript-eslint/no-floating-promises': [
        'error',
        { allowForKnownSafeCalls: [{ from: 'package', name: 'test', package: 'node:test' }] },
      ],
    },
  },
];
