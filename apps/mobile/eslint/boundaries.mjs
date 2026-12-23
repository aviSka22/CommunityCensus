/**
 * The import rules of S01 (system-overview section 2) and S04.
 *
 * 1. The record store, the sync engine, the form engine, the rules for text, the questions for
 *    reference data (S10), the list of places (S14), the looking for the location and for a family
 *    that was entered before (S15) run without a phone, so they import nothing from React Native
 *    or Expo. What the engine has to hear from the phone itself comes through the few files
 *    named here (S16).
 * 2. A screen never reaches past the services to storage or the network.
 * 3. The preferences file is not encrypted, so only the modules listed here may import its store.
 *    A stage that adds a flag adds its module, and says there why the flag is not personal.
 * 4. Only the network client talks to a server (S05).
 * 5. The form for a household asks for no role and no assignment, so any signed-in member can
 *    enrol (S12).
 * 6. One module asks the phone where it is, so that nothing can do it outside an open form (S15).
 */
const HEADLESS_MESSAGE =
  'This service imports nothing from React Native or Expo. Take it as an interface.';
const PREFERENCES_MESSAGE =
  'The preferences file is not encrypted and holds no personal data. Only the modules listed in eslint/boundaries.mjs import it.';
const MAY_IMPORT_PREFERENCES = [
  'src/storage/device-prefs/**',
  'src/i18n/index.ts', // the language
  'src/design-system/theme/appearance.tsx', // the theme and the text size
  'src/services/location/platform*.ts', // whether this phone was asked for its location
  'src/services/settings/**', // where all three are chosen, and whether the server has the language
  'src/dev/**', // the gallery's switches, the capture route and the tests' matrix
];
const SCREEN_MESSAGE = 'A screen never imports storage or the network. Go through a service.';

/** One for each thing that only the phone can say. */
const ENGINE_ADAPTERS = [
  'src/services/sync/adapters/background.ts', // a moment in the background
  'src/services/sync/adapters/front.ts', // the app is before somebody
  'src/services/sync/adapters/network.ts', // the network is back
];

const ofThePhone = {
  regex: '^(react|react-dom|react-native|expo)([-/].*)?$|^@(expo|react-native)(-.*)?/',
  message: HEADLESS_MESSAGE,
};
const aboveServices = {
  regex: '(^|/)(screens|design-system|dev)(/|$)',
  message: HEADLESS_MESSAGE,
};

const headless = [
  {
    name: 'communitycensus/headless-services',
    files: [
      ...['record-store', 'sync', 'form-engine', 'text', 'reference', 'places', 'location'],
      'duplicates',
    ].map((service) => `src/services/${service}/**/*.{ts,tsx}`),
    ignores: [...ENGINE_ADAPTERS, 'src/services/location/platform*.ts'], // the phone itself
    rules: { 'no-restricted-imports': ['error', { patterns: [ofThePhone, aboveServices] }] },
  },
  {
    name: 'communitycensus/engine-adapters',
    files: ENGINE_ADAPTERS,
    rules: { 'no-restricted-imports': ['error', { patterns: [aboveServices] }] },
  },
];

const storageOrNetwork = { regex: '(^|/)(storage|network)(/|$)', message: SCREEN_MESSAGE };

const screens = {
  name: 'communitycensus/screens-stay-above-services',
  files: ['src/screens/**/*.{ts,tsx}'],
  rules: { 'no-restricted-imports': ['error', { patterns: [storageOrNetwork] }] },
};

const roleOrAssignment = {
  regex: '(^|/)(access|team|[^/]*(role|assignment)[^/]*)(/|$)',
  message: 'Any signed-in member can add a household. Its form asks for no role and no assignment.',
};

const enrolling = [
  {
    name: 'communitycensus/form-asks-for-no-role',
    files: ['src/services/collection/**/*.{ts,tsx}'],
    rules: { 'no-restricted-imports': ['error', { patterns: [roleOrAssignment] }] },
  },
  {
    // The rule of the screens stands under the same name, so it is said again here.
    name: 'communitycensus/form-screens-ask-for-no-role',
    files: ['src/screens/collection/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [storageOrNetwork, roleOrAssignment] }],
    },
  },
];

const whereThePhoneIs = {
  regex: '^expo-location(/|$)',
  message: 'Only src/services/location/platform.ts asks the phone where it is.',
};
// The same rule under another name, so that it stands beside the two above.
const refused = (...patterns) => ({
  '@typescript-eslint/no-restricted-imports': ['error', { patterns }],
});

const preferences = {
  name: 'communitycensus/device-preferences',
  files: ['app/**/*.{ts,tsx}', 'src/**/*.{ts,tsx}'],
  ignores: MAY_IMPORT_PREFERENCES,
  rules: refused(
    { regex: '(^|/)device-prefs(/|$)', message: PREFERENCES_MESSAGE },
    whereThePhoneIs,
  ),
};
const oneAsksWhere = {
  name: 'communitycensus/one-asks-where-the-phone-is',
  files: MAY_IMPORT_PREFERENCES,
  ignores: ['src/services/location/platform*.ts'],
  rules: refused(whereThePhoneIs),
};

const NETWORK_MESSAGE = 'Only src/network talks to a server. Take the client of src/services/auth.';

const oneClient = {
  name: 'communitycensus/one-network-client',
  files: ['app/**/*.{ts,tsx}', 'src/**/*.{ts,tsx}'],
  ignores: ['src/network/**'],
  rules: {
    'no-restricted-globals': [
      'error',
      ...['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource'].map((name) => ({
        name,
        message: NETWORK_MESSAGE,
      })),
    ],
  },
};

export default [...headless, screens, ...enrolling, preferences, oneAsksWhere, oneClient];
