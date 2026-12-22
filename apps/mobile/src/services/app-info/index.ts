import * as Application from 'expo-application';
import Constants from 'expo-constants';

import { readVariant, type Variant } from '../../../config/identity';

export interface AppInfo {
  readonly variant: Variant;
  readonly version: string;
  readonly buildNumber: string;
}

/** What this build is. The variant comes from the build itself, never from the server. */
export function readAppInfo(): AppInfo {
  const variant: unknown = Constants.expoConfig?.extra?.['variant'];
  return {
    // A build that does not say what it is shows no test screens.
    variant: typeof variant === 'string' ? readVariant(variant) : 'production',
    version: Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? '',
    buildNumber: Application.nativeBuildVersion ?? '',
  };
}
