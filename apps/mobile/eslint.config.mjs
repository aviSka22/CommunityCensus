import { defineConfig, globalIgnores } from 'eslint/config';
import expoConfig from 'eslint-config-expo/flat.js';
import prettierConfig from 'eslint-config-prettier';

import boundaries from './eslint/boundaries.mjs';
import designSystem from './eslint/design-system.mjs';
import keptRecords from './eslint/kept-records.mjs';

export default defineConfig([
  globalIgnores([
    'android/**',
    'ios/**',
    'dist/**',
    'coverage/**',
    '.expo/**',
    'expo-env.d.ts',
    'eslint/fixtures/**',
    'src/network/generated/**',
  ]),
  expoConfig,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
    },
  },
  { rules: { 'no-console': 'error', eqeqeq: ['error', 'always'] } },
  // A command for a terminal, not a part of the app.
  { files: ['e2e/screens/run.ts'], rules: { 'no-console': 'off' } },
  ...boundaries,
  ...designSystem,
  ...keptRecords,
  prettierConfig,
]);
