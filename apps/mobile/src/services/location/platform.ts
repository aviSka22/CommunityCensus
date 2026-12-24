import {
  Accuracy,
  getForegroundPermissionsAsync,
  PermissionStatus,
  requestForegroundPermissionsAsync,
  watchPositionAsync,
  type LocationOptions,
} from 'expo-location';
import { Platform } from 'react-native';

import { devicePreferences } from '@/storage/device-prefs';

import type { LocationPlatform } from './service';

const OPTIONS: LocationOptions = {
  accuracy: Accuracy.Highest,
  // Otherwise the library waits until the phone has moved, and one that lies still gets no nearer.
  distanceInterval: 0,
  timeInterval: 1000,
  // Otherwise Android puts a question of its own over the form where the location is switched off.
  mayShowUserSettingsDialog: false,
};

/** An iPhone first gives the place that it knew last, which may be that of the family before. */
const OLD_MS = 10_000;

/** The app's own phone. Nothing else in the app asks where it is (S15). */
export const phoneLocation: LocationPlatform = {
  // The flag says nothing about a person: the system's question is put once for the whole phone.
  wasAsked: () => devicePreferences.all().locationAsked === 'yes',
  async ask() {
    // Noted first, so that an app that ends while the question stands does not put it again.
    devicePreferences.set('locationAsked', 'yes');
    const { status } = await getForegroundPermissionsAsync();
    if (status === PermissionStatus.UNDETERMINED) await requestForegroundPermissionsAsync();
  },
  isAllowed: async () => (await getForegroundPermissionsAsync()).granted,
  async watch(onFix) {
    // Only an iPhone tells the time by its own clock, so only there is it known what is old.
    const oldest = Platform.OS === 'ios' ? Date.now() - OLD_MS : -Infinity;
    const watching = await watchPositionAsync(OPTIONS, ({ coords, timestamp }) => {
      if (timestamp >= oldest) onFix(coords);
    });
    return () => watching.remove();
  },
};
