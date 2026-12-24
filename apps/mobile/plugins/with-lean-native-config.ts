import {
  AndroidConfig,
  withAndroidManifest,
  withExpoPlist,
  withInfoPlist,
  type ConfigPlugin,
} from 'expo/config-plugins';

const ANDROID_UPDATE_PREFIX = 'expo.modules.updates.';
const IOS_UPDATE_PREFIX = 'EXUpdates';

/** With one of these expo-location goes on reading the location behind another app. */
const LOCATION_SERVICES = [
  'expo.modules.location.services.LocationTaskService',
  'expo.modules.location.next.locationForegroundService.LocationForegroundService',
];

/**
 * Removes what Expo writes into the native projects by default and this app must not carry.
 *
 * - Over-the-air update settings: written even with no update client installed. There are no such
 *   updates (PA-46, ADR-0051), so the built files say nothing about them.
 * - The "precise location" text for a second question the app never asks.
 * - The two services for reading the location in the background, which nothing here starts (S15).
 * - The developer launcher's local-network text, outside development builds.
 */
const withLeanNativeConfig: ConfigPlugin<{ isDevelopment: boolean }> = (config, options) => {
  const withCleanManifest = withAndroidManifest(config, (mod) => {
    AndroidConfig.Manifest.ensureToolsAvailable(mod.modResults);
    for (const application of mod.modResults.manifest.application ?? []) {
      application['meta-data'] = (application['meta-data'] ?? []).filter(
        (item) => !item.$['android:name'].startsWith(ANDROID_UPDATE_PREFIX),
      );
      // The library declares them itself, so the app's own manifest has to say that they go.
      const isKept = ({ $ }: { $: { 'android:name': string } }) =>
        !LOCATION_SERVICES.includes($['android:name']);
      const gone = LOCATION_SERVICES.map((name) => ({
        $: { 'android:name': name, 'tools:node': 'remove' },
      }));
      application.service = [...(application.service ?? []).filter(isKept), ...gone];
    }
    return mod;
  });
  const withCleanExpoPlist = withExpoPlist(withCleanManifest, (mod) => {
    mod.modResults = Object.fromEntries(
      Object.entries(mod.modResults).filter(([key]) => !key.startsWith(IOS_UPDATE_PREFIX)),
    );
    return mod;
  });
  return withInfoPlist(withCleanExpoPlist, (mod) => {
    delete mod.modResults['NSLocationTemporaryUsageDescriptionDictionary'];
    if (!options.isDevelopment) delete mod.modResults['NSLocalNetworkUsageDescription'];
    return mod;
  });
};

export default withLeanNativeConfig;
