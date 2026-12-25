const preset = require('jest-expo/jest-preset');

// The app's tests. `npm test` runs them all; none needs a phone or a network.
/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  testMatch: ['**/*.test.{ts,tsx}'],
  testPathIgnorePatterns: ['/node_modules/', '/android/', '/ios/'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  // For what a test takes from `tools/`, where no modules are installed.
  modulePaths: ['<rootDir>/node_modules'],
  // The signature library ships as modern modules that Jest must translate, like Expo's own.
  transformIgnorePatterns: preset.transformIgnorePatterns.map((pattern) =>
    pattern.replace('(?!(', '(?!(@noble|'),
  ),
};
