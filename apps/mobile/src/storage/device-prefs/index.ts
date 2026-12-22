import { useSyncExternalStore } from 'react';

import { preferenceFiles } from './files';
import type { PreferenceKey, Preferences } from './keys';
import { openPreferences } from './store';

export type { Appearance, PreferenceKey, Preferences } from './keys';

export const devicePreferences = openPreferences(preferenceFiles);

/** One setting, followed: the caller draws again when it changes. */
export function usePreference<K extends PreferenceKey>(key: K): Preferences[K] {
  const read = () => devicePreferences.all()[key];
  return useSyncExternalStore(devicePreferences.subscribe, read, read);
}
