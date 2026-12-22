import * as Application from 'expo-application';
import Constants from 'expo-constants';

import { readApiBaseUrl, readVariant, type Variant } from '../../../config/identity';

export interface AppInfo {
  readonly variant: Variant;
  readonly version: string;
  readonly buildNumber: string;
  /** The census server that this build talks to. */
  readonly apiBaseUrl: string;
}

/** What this build is. The variant comes from the build itself, never from the server. */
export function readAppInfo(): AppInfo {
  const said = (Constants.expoConfig?.extra ?? {}) as Readonly<Record<string, unknown>>;
  const { variant: saidVariant, apiBaseUrl } = said;
  // A build that does not say what it is shows no test screens.
  const variant = typeof saidVariant === 'string' ? readVariant(saidVariant) : 'production';
  return {
    variant,
    // Checked again here, so that nothing in the build can bring clear text with it.
    apiBaseUrl: readApiBaseUrl(variant, typeof apiBaseUrl === 'string' ? apiBaseUrl : undefined),
    version: Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? '',
    buildNumber: Application.nativeBuildVersion ?? '',
  };
}
