/**
 * The two import rules of S01 (system-overview section 2).
 *
 * 1. The record store and the sync engine run without a phone, so they import nothing from
 *    React Native or Expo.
 * 2. A screen never reaches past the services to storage or the network.
 */
const HEADLESS_MESSAGE =
  'The record store and the sync engine import nothing from React Native or Expo. Take it as an interface.';
const SCREEN_MESSAGE = 'A screen never imports storage or the network. Go through a service.';

const headless = {
  name: 'communitycensus/headless-services',
  files: ['src/services/record-store/**/*.{ts,tsx}', 'src/services/sync/**/*.{ts,tsx}'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            regex: '^(react|react-dom|react-native|expo)([-/].*)?$|^@(expo|react-native)(-.*)?/',
            message: HEADLESS_MESSAGE,
          },
          {
            regex: '(^|/)(screens|design-system|dev)(/|$)',
            message: HEADLESS_MESSAGE,
          },
        ],
      },
    ],
  },
};

const screens = {
  name: 'communitycensus/screens-stay-above-services',
  files: ['src/screens/**/*.{ts,tsx}'],
  rules: {
    'no-restricted-imports': [
      'error',
      { patterns: [{ regex: '(^|/)(storage|network)(/|$)', message: SCREEN_MESSAGE }] },
    ],
  },
};

export default [headless, screens];
