import type { ConfigContext, ExpoConfig } from 'expo/config';

import publishedKeys from '../../data/reference/receipt/test-public-keys.json';

import {
  APP_SLUG,
  IDENTITY,
  STORE_URL,
  readApiBaseUrl,
  readBuildNumber,
  readHasCipher,
  readVariant,
} from './config/identity.ts';
import purposeTexts from './config/locales/en.json';
import productionKeys from './config/receipt-keys.production.json';
import { readReceiptKeys } from './config/receipt-keys.ts';
import { version } from './package.json';
import withLeanNativeConfig from './plugins/with-lean-native-config.ts';
import withNetworkTrust from './plugins/with-network-trust.ts';
import withNoBackup from './plugins/with-no-backup.ts';

/**
 * What the shrinking of a release build must leave, beyond what the libraries say themselves.
 * Android's own store of background work makes its database by name, and the rule that comes with
 * it keeps the class but not its constructor: without this no release build starts (DEF-09).
 */
const KEPT_BY_NAME = '-keep class * extends androidx.room.RoomDatabase { <init>(); }';

/** The lowest phones the app runs on. Not raised during the count (ADR-0028). */
const ANDROID_MIN_SDK = 24;
const IOS_MIN_VERSION = '16.4';

const BRAND = '#0B4F8A';
const WHITE = '#FFFFFF';

/**
 * Permissions some library declares and this app must never hold.
 * Location is read only inside an open form; contacts are only picked from; there is no sound.
 */
const NEVER_ON_ANDROID = [
  'android.permission.ACCESS_BACKGROUND_LOCATION',
  'android.permission.RECORD_AUDIO',
  'android.permission.WRITE_CONTACTS',
];

export default function appConfig(_context: ConfigContext): ExpoConfig {
  const variant = readVariant(process.env.APP_VARIANT);
  const buildNumber = readBuildNumber(process.env.BUILD_NUMBER);
  const identity = IDENTITY[variant];
  const isDevelopment = variant === 'development';
  const useSQLCipher = readHasCipher(variant, process.env.WITHOUT_CIPHER);

  const config: ExpoConfig = {
    name: identity.name,
    slug: APP_SLUG,
    version,
    scheme: identity.applicationId,
    platforms: ['android', 'ios'],
    orientation: 'portrait',
    icon: './assets/images/icon.png',
    // The theme is the member's choice inside the app (S04); the phone's setting is one of the choices.
    userInterfaceStyle: 'automatic',
    locales: { en: './config/locales/en.json', kn: './config/locales/kn.json' },
    android: {
      package: identity.applicationId,
      versionCode: buildNumber,
      allowBackup: false,
      adaptiveIcon: {
        foregroundImage: './assets/images/icon-foreground.png',
        backgroundColor: BRAND,
      },
      blockedPermissions: isDevelopment
        ? NEVER_ON_ANDROID
        : [...NEVER_ON_ANDROID, 'android.permission.SYSTEM_ALERT_WINDOW'],
    },
    ios: {
      bundleIdentifier: identity.applicationId,
      buildNumber: String(buildNumber),
      deploymentTarget: IOS_MIN_VERSION,
      supportsTablet: true,
      requireFullScreen: true,
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
        NSAppTransportSecurity: {
          NSAllowsArbitraryLoads: false,
          // The development client loads its code from the developer's own machine.
          NSAllowsLocalNetworking: isDevelopment,
        },
      },
    },
    plugins: [
      // The router's own list of every page is no screen of the app.
      ['expo-router', { root: './app', sitemap: false }],
      [
        'expo-build-properties',
        {
          android: {
            minSdkVersion: ANDROID_MIN_SDK,
            compileSdkVersion: 37,
            targetSdkVersion: 36,
            buildToolsVersion: '37.0.0',
            usesCleartextTraffic: false,
            networkInspector: isDevelopment,
            extraProguardRules: KEPT_BY_NAME,
          },
          ios: { networkInspector: isDevelopment },
        },
      ],
      ['expo-splash-screen', { backgroundColor: WHITE, image: './assets/images/icon.png' }],
      ['expo-sqlite', { useSQLCipher, enableFTS: false }],
      // Both libraries write the same iPhone text, and the last one wins, so both are given it.
      [
        'expo-secure-store',
        {
          faceIDPermission: purposeTexts.ios.NSFaceIDUsageDescription,
          // The library's own rules leave out its entries only. with-no-backup leaves out everything.
          configureAndroidBackup: false,
        },
      ],
      [
        'expo-local-authentication',
        { faceIDPermission: purposeTexts.ios.NSFaceIDUsageDescription },
      ],
      ['expo-notifications', { color: BRAND }],
      'expo-background-task',
      [
        'expo-location',
        {
          locationWhenInUsePermission: purposeTexts.ios.NSLocationWhenInUseUsageDescription,
          locationAlwaysAndWhenInUsePermission: false,
          locationAlwaysPermission: false,
          motionUsagePermission: false,
          isAndroidBackgroundLocationEnabled: false,
          isAndroidForegroundServiceEnabled: false,
        },
      ],
      [
        'expo-image-picker',
        {
          cameraPermission: purposeTexts.ios.NSCameraUsageDescription,
          photosPermission: purposeTexts.ios.NSPhotoLibraryUsageDescription,
          microphonePermission: false,
        },
      ],
      ['expo-contacts', { contactsPermission: purposeTexts.ios.NSContactsUsageDescription }],
      ['expo-localization', { supportedLocales: ['en', 'kn'] }],
      // Linked into the build, so no screen waits for a font. The file's name is the family's name.
      [
        'expo-font',
        {
          fonts: [
            './assets/fonts/NotoSansKannada-Regular.ttf',
            './assets/fonts/NotoSansKannada-SemiBold.ttf',
          ],
        },
      ],
      'expo-status-bar',
      'expo-system-ui',
      ...(isDevelopment ? ['expo-dev-client'] : []),
    ],
    experiments: { typedRoutes: true },
    extra: {
      variant,
      apiBaseUrl: readApiBaseUrl(variant, process.env.API_BASE_URL),
      storeUrl: STORE_URL,
      receiptKeys: readReceiptKeys(
        variant,
        process.env.RECEIPT_PUBLIC_KEYS,
        productionKeys,
        publishedKeys,
      ),
      // Settings leads a tester to the checks of the build. Production has no such page.
      ...(variant === 'production' ? {} : { testPage: '/self-check' }),
    },
  };
  const testAuthority = process.env.TEST_AUTHORITY || undefined;
  const lean = withNoBackup(withLeanNativeConfig(config, { isDevelopment }));
  return withNetworkTrust(lean, { variant, testAuthority });
}
